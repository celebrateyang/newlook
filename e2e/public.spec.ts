import { test, expect } from "@playwright/test";
for (const locale of ["en", "zh"]) {
  test(`${locale}: public entry, upload validation and private status`, async ({ page, request }) => {
    await page.goto(`/${locale}`, { waitUntil: "commit" });
    await expect(page.locator("h1")).toHaveCount(1);
    await page.waitForLoadState("load");
    // Measure settled layout; a persistent overflow still fails after the timeout.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goto(`/${locale}/upload`, { waitUntil: "commit" });
    const input = page.locator('input[type="file"]').first();
    await input.setInputFiles({ name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") });
    await expect(page.getByText(locale === "zh" ? "请选择 JPG、PNG 或 WebP 图片。" : "Choose a JPG, PNG or WebP image.", { exact: true })).toBeVisible();
    expect((await request.get("/api/privacy")).status()).toBe(401);
    expect((await request.get("/api/privacy/account-status")).status()).toBe(404);
    await page.goto(`/${locale}/settings/deletion-status`, { waitUntil: "commit" });
    await expect(page.locator("h1")).toHaveText(locale === "zh" ? "账户删除进度" : "Account deletion progress");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
  test(`${locale}: marketplace entry stays private and closed`, async ({ page, request }) => {
    for (const path of ["requests", "stylist/profile", "admin/marketplace"]) {
      const response = await page.goto(`/${locale}/${path}`, { waitUntil: "commit" });
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
      await page.waitForLoadState("load");
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    expect((await request.get("/api/marketplace/requests")).status()).toBe(401);
    expect((await request.get("/api/marketplace/profile")).status()).toBe(401);
    expect((await request.get("/api/marketplace/admin")).status()).toBe(401);
  });
  test(`${locale}: review cards show the full salon address`, async ({ page }) => {
    await page.route(/\/api\/marketplace\/admin\?/, route => route.fulfill({ json: { page: [{ version: { _id: "example-version", profileId: "example-profile", name: "Example stylist", salon: { name: "Example salon", address: "Example Road 1", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" } }, services: ["cut"], specialties: ["cut"], introduction: "Example introduction" }, profileVersion: 1 }], isDone: true, continueCursor: "" } }));
    await page.goto(`/${locale}/admin/marketplace`, { waitUntil: "commit" });
    await expect(page.getByText("上海市 徐汇区 · Example Road 1")).toBeVisible();
    await page.getByRole("button", { name: locale === "zh" ? "已审核" : "Approved" }).click();
    await expect(page.getByText("上海市 徐汇区 · Example Road 1")).toBeVisible();
    await page.waitForLoadState("load");
    // Measure settled layout; a persistent overflow still fails after the timeout.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
