import { test, expect } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";
import { state } from "./safety";

// No AI calls or photos: only disposable Clerk development accounts and text.
test("development accounts: private text draft and cross-account isolation", async ({ page, browser }) => {
  const data = await state();
  await page.goto("/en/requests");
  await clerk.signIn({ page, emailAddress: data.users[0].email });
  await page.reload();
  await expect(page.getByRole("heading", { name: "New text draft" })).toBeVisible();
  const start = Date.now() + 3 * 86400_000;
  const payload = { action: "save", expectedVersion: 0, idempotencyKey: crypto.randomUUID(), data: { title: "Disposable test haircut", description: "A fictional haircut request with practical daily styling requirements.", currentLength: "shoulder", unacceptableChanges: "no coloring", region: { provinceCode: "33", cityCode: "3301", districtCode: "330106" }, services: ["cut"], availability: [{ start, end: start + 3600_000 }], adjacentAllowed: false } };
  const created = await page.request.post("/api/marketplace/requests", { headers: { Origin: "http://localhost:3000" }, data: payload });
  expect(created.status()).toBe(200);
  const { requestId, version } = await created.json() as { requestId: string; version: number };
  await page.reload();
  await expect(page.getByRole("heading", { name: "Disposable test haircut" })).toBeVisible();
  const other = await browser.newContext(), otherPage = await other.newPage();
  try {
    await otherPage.goto("/en/requests");
    await clerk.signIn({ page: otherPage, emailAddress: data.users[1].email });
    const otherList = await otherPage.request.get("/api/marketplace/requests");
    expect(otherList.status()).toBe(200);
    expect(JSON.stringify(await otherList.json())).not.toContain(requestId);
    const forbidden = await otherPage.request.post("/api/marketplace/requests", { headers: { Origin: "http://localhost:3000" }, data: { action: "delete", requestId, expectedVersion: version, idempotencyKey: crypto.randomUUID() } });
    expect(forbidden.status()).toBe(404);
    expect((await otherPage.request.get("/api/marketplace/admin")).status()).toBe(404);
  } finally { await other.close(); }
  const closed = await page.request.post("/api/marketplace/requests", { headers: { Origin: "http://localhost:3000" }, data: { action: "publish", requestId, expectedVersion: version, audienceConsent: true, idempotencyKey: crypto.randomUUID() } });
  expect(closed.status()).toBe(409);
  expect((await closed.json()).error).toBe("MARKETPLACE_CLOSED");
  const removed = await page.request.post("/api/marketplace/requests", { headers: { Origin: "http://localhost:3000" }, data: { action: "delete", requestId, expectedVersion: version, idempotencyKey: crypto.randomUUID() } });
  expect(removed.ok()).toBe(true);
});

test("development account: application prefill is editable and does not overwrite a saved profile", async ({ page }) => {
  const data = await state();
  await page.goto("/en/stylists", { waitUntil: "commit" });
  await clerk.signIn({ page, emailAddress: data.users[0].email });
  const application = { name: "Test stylist", phone: "13800138000", wechat: "test_wechat", provinceCode: "31", cityCode: "3101", districtCode: "310104", salon: "Fictional salon", address: "Example street 1", location: { latitude: 31.2, longitude: 121.4, coordinateSystem: "WGS84", source: "map" }, experienceYears: 5, specialties: ["short", "perm"], portfolioUrl: "", introduction: "An example introduction.", consent: true };
  const saveApplication = (body: typeof application) => page.request.post("/api/stylist-application", { headers: { Origin: "http://localhost:3000" }, data: body });
  expect((await saveApplication(application)).ok()).toBe(true);
  await page.goto("/en/stylist/profile", { waitUntil: "commit" });
  const name = page.getByRole("textbox", { name: "Professional name" });
  await expect(name).toHaveValue("Test stylist");
  await expect(page.getByRole("group", { name: "Specialties" }).getByRole("checkbox", { name: "Short hair" })).toBeChecked();
  await expect(page.getByRole("group", { name: "Services" }).getByRole("checkbox", { name: "Perm", exact: true })).toBeChecked();
  await expect(page.getByRole("group", { name: "Services" }).getByRole("checkbox", { name: "Consultation" })).not.toBeChecked();
  await expect(page.getByRole("textbox", { name: "Introduction" })).toHaveValue(application.introduction);
  const consent = page.getByRole("checkbox", { name: /I consent to displaying/ });
  await expect(consent).not.toBeChecked();
  expect((await (await page.request.get("/api/marketplace/profile")).json()).profile).toBeNull();
  await name.fill("Edited profile name");
  await consent.check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("button", { name: "Submit for review" })).toBeVisible();
  expect((await saveApplication({ ...application, name: "Changed application" })).ok()).toBe(true);
  await page.reload({ waitUntil: "commit" });
  await expect(name).toHaveValue("Edited profile name");
});
