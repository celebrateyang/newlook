import { expect, test, type Page } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { state } from "./safety";

test("two stylists compete once and deletion removes marketplace media and account", async ({ page, browser }) => {
  test.setTimeout(1_500_000);
  const users = await state(), contexts = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  let first = await contexts[0].newPage();
  const admin = await contexts[1].newPage();
  const origin = { Origin: "http://localhost:3000" }, key = () => randomUUID(), base = "http://localhost:3000";
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=", "base64");
  const keys: string[] = [];
  try {
    for (const [tab, user] of [[page, users.users[0]], [first, users.users[1]], [admin, users.users[2]]] as const) {
      await tab.goto(`${base}/zh/requests`, { waitUntil: "commit" });
      await clerk.signIn({ page: tab, emailAddress: user.email });
    }
    await first.close();
    const second = await contexts[2].newPage();
    await second.goto(`${base}/zh/requests`, { waitUntil: "commit" });
    await clerk.signIn({ page: second, emailAddress: users.users[3].email });
    await second.close();
    first = await contexts[0].newPage();
    const secondTab = await contexts[2].newPage();
    for (const [tab, name] of [[first, "竞争测试理发师甲"], [secondTab, "竞争测试理发师乙"]] as const) {
      const app = { name, phone: "13800138000", wechat: "", provinceCode: "31", cityCode: "3101", districtCode: "310104", salon: "竞争测试门店", address: "测试路 1 号", location: { latitude: 31.2, longitude: 121.4, coordinateSystem: "WGS84", source: "map" }, experienceYears: 5, specialties: ["cut"], portfolioUrl: "", introduction: "虚构测试资料", consent: true };
      expect((await tab.request.post(`${base}/api/stylist-application`, { headers: origin, data: app })).status()).toBe(200);
      expect((await tab.request.post(`${base}/api/marketplace/profile`, { headers: origin, data: { action: "save", name, services: ["cut"], specialties: ["cut"], introduction: "虚构测试资料", consent: true, expectedVersion: 0, idempotencyKey: key() } })).status()).toBe(200);
      expect((await tab.request.post(`${base}/api/marketplace/profile`, { headers: origin, data: { action: "submit", expectedVersion: 1, idempotencyKey: key() } })).status()).toBe(200);
    }
    await admin.goto(`${base}/zh/admin/marketplace`, { waitUntil: "commit" });
    for (const name of ["竞争测试理发师甲", "竞争测试理发师乙"]) {
      const review = admin.locator("article").filter({ has: admin.getByRole("heading", { name }) });
      await expect(review).toBeVisible();
      await review.getByRole("textbox", { name: "处理原因" }).fill("专用竞争测试");
      await review.getByRole("button", { name: "通过", exact: true }).click();
      await expect(review).toHaveCount(0);
    }
    await admin.close();
    for (const tab of [first, secondTab]) {
      await tab.goto(`${base}/zh/stylist/profile`, { waitUntil: "commit" });
      await tab.getByRole("button", { name: "开启测试接单" }).click();
      await expect(tab.getByRole("link", { name: "进入测试工作台" })).toBeVisible();
    }
    const uploads: Record<string, string> = {};
    for (const type of ["original", "reference"] as const) {
      const response = await page.request.post(`${base}/api/r2/upload-url`, { data: { type, mimeType: "image/png", size: png.length } });
      expect(response.status()).toBe(200);
      const signed = await response.json() as { uploadUrl: string; key: string };
      keys.push(signed.key);
      expect((await page.request.put(signed.uploadUrl, { data: png, headers: { "Content-Type": "image/png" } })).ok()).toBeTruthy();
      const complete = await page.request.post(`${base}/api/uploads/complete`, { data: { type, key: signed.key, mimeType: "image/png", size: png.length, width: 1, height: 1 } });
      expect(complete.status()).toBe(200); uploads[type] = (await complete.json()).uploadId;
    }
    const start = Math.ceil((Date.now() + 3 * 86400_000) / 60_000) * 60_000;
    const saved = await page.request.post(`${base}/api/marketplace/requests`, { headers: origin, data: { action: "save", expectedVersion: 0, idempotencyKey: key(), data: { title: "竞争测试发型需求", description: "这是虚构竞争测试需求，希望剪一款便于日常打理的短发造型。", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], currentLength: "齐肩", unacceptableChanges: "不染色", availability: [{ start, end: start + 3 * 3600_000 }], adjacentAllowed: false } } });
    expect(saved.status()).toBe(200);
    const { requestId } = await saved.json() as { requestId: string };
    for (const [type, purpose, version] of [["original", "current", 1], ["reference", "target", 2]] as const) {
      expect((await page.request.post(`${base}/api/marketplace/media`, { headers: origin, data: { action: "attach", requestId, expectedVersion: version, purpose, uploadId: uploads[type], idempotencyKey: key() } })).status()).toBe(200);
    }
    const mediaResponse = await page.request.get(`${base}/api/marketplace/media?requestId=${encodeURIComponent(requestId)}`);
    const { media } = await mediaResponse.json() as { media: { _id: string; purpose: string }[] };
    const current = media.find(m => m.purpose === "current")!._id, target = media.find(m => m.purpose === "target")!._id;
    expect((await page.request.post(`${base}/api/marketplace/requests`, { headers: origin, data: { action: "publish", requestId, expectedVersion: 3, audienceConsent: true, targetConsent: true, idempotencyKey: key() } })).status()).toBe(200);
    const image = (tab: Page, id: string) => tab.request.get(`${base}/api/marketplace/media/${id}/image`);
    expect((await image(first, target)).status()).toBe(200);
    expect((await image(first, current)).status()).toBe(404);
    expect((await image(secondTab, current)).status()).toBe(404);
    const requested = await first.request.post(`${base}/api/marketplace/media`, { headers: origin, data: { action: "request", mediaId: current, idempotencyKey: key() } });
    expect(requested.status()).toBe(200);
    const grantId = await requested.json() as string;
    expect((await page.request.post(`${base}/api/marketplace/media`, { headers: origin, data: { action: "decide", grantId, approve: true, idempotencyKey: key() } })).status()).toBe(200);
    expect((await image(first, current)).status()).toBe(200);
    expect((await image(secondTab, current)).status()).toBe(404);
    const offerIds: string[] = [];
    for (const [index, tab] of [first, secondTab].entries()) {
      const response = await tab.request.post(`${base}/api/marketplace/workbench`, { headers: origin, data: { requestId, expectedRequestVersion: 4, expectedOfferVersion: 0, idempotencyKey: key(), consent: true, contact: { phone: index ? "13900139000" : "13800138000" }, plan: { description: "虚构服务方案，剪出便于日常打理的层次短发造型。", feasibility: "可以实现", adjustments: "现场确认长度", included: "剪发", excluded: "染发", start, durationMinutes: 60, price: { type: "fixed", minFen: (index + 1) * 10000, maxFen: (index + 1) * 10000 } } } });
      expect(response.status()).toBe(200); offerIds.push((await response.json()).offerId);
    }
    for (const tab of [first, secondTab]) expect((await tab.request.get(`${base}/api/marketplace/offers?requestId=${requestId}`)).status()).toBe(404);
    const comparison = await page.request.get(`${base}/api/marketplace/offers?requestId=${requestId}`);
    expect((await comparison.json()).offers).toHaveLength(2);
    const commands = offerIds.map(offerId => ({ requestId, offerId, expectedRequestVersion: 4, expectedOfferVersion: 1, idempotencyKey: key(), contact: { phone: "13700137000" }, consent: true }));
    const results = await Promise.all(commands.map(data => page.request.post(`${base}/api/marketplace/offers`, { headers: origin, data })));
    expect(results.map(r => r.status()).filter(code => code === 200)).toHaveLength(1);
    const winnerIndex = results.findIndex(r => r.status() === 200), winner = winnerIndex === 0 ? first : secondTab, loser = winnerIndex === 0 ? secondTab : first;
    const { bookingId } = await results[winnerIndex].json() as { bookingId: string };
    const retry = await page.request.post(`${base}/api/marketplace/offers`, { headers: origin, data: commands[winnerIndex] });
    expect((await retry.json()).bookingId).toBe(bookingId);
    expect((await loser.request.get(`${base}/api/marketplace/bookings?id=${bookingId}`)).status()).toBe(404);
    expect((await image(loser, target)).status()).toBe(404);
    expect((await image(first, current)).status()).toBe(winnerIndex === 0 ? 200 : 404);
    console.log("Two-stylist competition and unique booking verified; checking deletion.");
    const eraseImage = await page.request.delete(`${base}/api/privacy`, { headers: origin, data: { scope: "upload", id: uploads.original, confirm: "DELETE" } });
    expect(eraseImage.status()).toBe(202);
    expect((await image(winner, current)).status()).toBe(404);
    expect((await winner.request.get(`${base}/api/marketplace/bookings?id=${bookingId}`)).status()).toBe(200);
    const eraseAccount = await page.request.delete(`${base}/api/privacy`, { headers: origin, data: { scope: "account", confirm: "DELETE" } });
    expect(eraseAccount.status()).toBe(202);
    const receipt = (await eraseAccount.json()).receipt as string;
    expect(receipt).toMatch(/^[a-f0-9]{64}$/);
    const after = await winner.request.get(`${base}/api/marketplace/bookings?id=${bookingId}`);
    const result = await after.json() as { booking: { status: string }; contact: unknown };
    expect(result.booking.status).toBe("cancelled"); expect(result.contact).toBeNull();
    expect((await image(winner, target)).status()).toBe(404);
    console.log("Account and access revoked; waiting for the real 15-minute R2 deletion grace period.");
    await expect.poll(async () => { const r = await page.request.get(`${base}/api/privacy/account-status`, { headers: { Authorization: `Bearer ${receipt}` } }); return r.ok() && (await r.json()).complete; }, { timeout: 1_200_000, intervals: [15000] }).toBe(true);
    const r2 = new S3Client({ region: "auto", endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! } });
    for (const objectKey of keys) {
      let status = 200;
      try { await r2.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: objectKey })); } catch (error) { status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode ?? 0; }
      expect(status).toBe(404);
    }
    console.log("Account deletion receipt completed and both synthetic R2 objects returned 404.");
  } finally { await Promise.all(contexts.map(context => context.close())); }
});
