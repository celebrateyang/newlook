import { expect, test } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";
import { state } from "./safety";

test("development-only Shanghai text flow: review, publish, offer and mutual agreement", async ({ page, browser }) => {
  const users = await state();
  const stylistContext = await browser.newContext({ baseURL: "http://localhost:3000" });
  const adminContext = await browser.newContext({ baseURL: "http://localhost:3000" });
  const stylist = await stylistContext.newPage(), admin = await adminContext.newPage();
  let portfolioImageUrl: string | null = null;
  page.setDefaultTimeout(30_000); stylist.setDefaultTimeout(30_000); admin.setDefaultTimeout(30_000);
  try {
    await page.goto("/zh/requests", { waitUntil: "commit" });
    await clerk.signIn({ page, emailAddress: users.users[0].email });
    await stylist.goto("/zh/stylists", { waitUntil: "commit" });
    await clerk.signIn({ page: stylist, emailAddress: users.users[1].email });
    await admin.goto("/zh/admin/marketplace", { waitUntil: "commit" });
    await clerk.signIn({ page: admin, emailAddress: users.users[2].email });
    expect((await stylist.request.get("/api/marketplace/settings")).status()).toBe(404);
    const rollout = await admin.request.get("/api/marketplace/settings?cityCode=3101");
    expect(rollout.status()).toBe(200);
    expect((await rollout.json()).implementationReady).toBe(false);

    const app = { name: "测试理发师", phone: "13800138000", wechat: "", provinceCode: "31", cityCode: "3101", districtCode: "310104", salon: "虚构测试门店", address: "测试路 1 号", location: { latitude: 31.2, longitude: 121.4, coordinateSystem: "WGS84", source: "map" }, experienceYears: 5, specialties: ["cut"], portfolioUrl: "", introduction: "虚构测试资料", consent: true };
    expect((await stylist.request.post("/api/stylist-application", { headers: { Origin: "http://localhost:3000" }, data: app })).status()).toBe(200);
    if (process.env.E2E_PORTFOLIO === "1") {
      await stylist.goto("/zh/stylist/profile", { waitUntil: "commit" });
      await stylist.getByRole("checkbox", { name: "我确认有权上传和展示这张图片。" }).check();
      const png = await (await import("sharp")).default({ create: { width: 8, height: 8, channels: 3, background: "#bd947c" } }).png().toBuffer();
      await stylist.locator('input[type="file"]').setInputFiles({ name: "fictional.png", mimeType: "image/png", buffer: png });
      await expect(stylist.getByRole("checkbox", { name: "加入新版本" })).toBeChecked();
      await expect.poll(() => stylist.getByRole("img", { name: "真人作品" }).first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      portfolioImageUrl = await stylist.getByRole("img", { name: "真人作品" }).first().getAttribute("src");
      expect((await page.request.get(portfolioImageUrl!)).status()).toBe(404);
      await stylist.getByRole("checkbox", { name: "我同意审核通过后展示以上职业资料及门店信息。" }).check();
      await stylist.getByRole("button", { name: "保存草稿" }).click();
      await stylist.getByRole("button", { name: "提交审核" }).click();
    } else {
      expect((await stylist.request.post("/api/marketplace/profile", { headers: { Origin: "http://localhost:3000" }, data: { action: "save", name: "测试理发师", services: ["cut"], specialties: ["cut"], introduction: "虚构测试资料", consent: true, expectedVersion: 0, idempotencyKey: crypto.randomUUID() } })).status()).toBe(200);
      expect((await stylist.request.post("/api/marketplace/profile", { headers: { Origin: "http://localhost:3000" }, data: { action: "submit", expectedVersion: 1, idempotencyKey: crypto.randomUUID() } })).status()).toBe(200);
    }
    await admin.reload({ waitUntil: "commit" });
    const review = admin.locator("article").filter({ has: admin.getByRole("heading", { name: "测试理发师" }) });
    await expect(review).toBeVisible();
    if (process.env.E2E_PORTFOLIO === "1") await expect.poll(() => review.getByRole("img", { name: "真人作品" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await review.getByRole("textbox", { name: "处理原因" }).fill("专用测试审核");
    await review.getByRole("button", { name: "通过", exact: true }).click();
    await expect(review).toHaveCount(0);
    await stylist.goto("/zh/stylist/profile", { waitUntil: "commit" });
    await expect(stylist.getByText("资料状态：已审核")).toBeVisible();
    await stylist.getByRole("button", { name: "开启测试接单" }).click();
    await expect(stylist.getByRole("link", { name: "进入测试工作台" })).toBeVisible();
    console.log("Disposable stylist profile reviewed and accepting enabled.");
    if (process.env.E2E_PORTFOLIO === "1") {
      expect((await page.request.get(portfolioImageUrl!)).status()).toBe(200);
      await stylist.getByRole("button", { name: "撤回授权并删除" }).click();
      await expect(stylist.getByRole("img", { name: "真人作品" })).toHaveCount(0);
      expect((await page.request.get(portfolioImageUrl!)).status()).toBe(404);
      console.log("Portfolio upload, review, customer access and revocation passed.");
      return;
    }

    const start = Math.ceil((Date.now() + 3 * 86400_000) / 60_000) * 60_000;
    await page.goto("/zh/requests", { waitUntil: "commit" });
    await page.getByLabel("省份").selectOption("31");
    await expect(page.getByLabel("城市").locator('option[value="3101"]')).toHaveCount(1);
    const draft = { action: "save", expectedVersion: 0, idempotencyKey: crypto.randomUUID(), data: { title: "虚构测试剪发需求", description: "这是虚构测试需求，希望剪一款方便日常打理的短发，不需要真实服务。", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], currentLength: "齐肩", unacceptableChanges: "不染色", availability: [{ start, end: start + 3 * 3600_000 }], adjacentAllowed: false } };
    if (process.env.E2E_REQUEST_PICKER === "1") {
      const png = await (await import("sharp")).default({ create: { width: 8, height: 8, channels: 3, background: "#b69b83" } }).png().toBuffer();
      for (const type of ["original", "reference"] as const) {
        const signed = await page.request.post("/api/r2/upload-url", { data: { type, mimeType: "image/png", size: png.length } });
        expect(signed.status()).toBe(200);
        const { uploadUrl, key } = await signed.json() as { uploadUrl: string; key: string };
        expect((await page.request.put(uploadUrl, { data: png, headers: { "Content-Type": "image/png" } })).ok()).toBeTruthy();
        expect((await page.request.post("/api/uploads/complete", { data: { type, key, mimeType: "image/png", size: png.length, width: 8, height: 8 } })).status()).toBe(200);
      }
      await page.getByLabel("城市").selectOption("3101");
      await page.locator("form select").nth(2).selectOption("310104");
      await page.getByLabel("标题（5–60 字）").fill(draft.data.title);
      await page.getByLabel("需求说明（20–1000 字）").fill(draft.data.description);
      await page.getByLabel("当前大致长度").fill(draft.data.currentLength);
      await page.getByLabel("不能接受的变化").fill(draft.data.unacceptableChanges);
      await page.getByLabel("剪发", { exact: true }).check();
      const beijing = (value: number) => new Date(value + 8 * 3600_000).toISOString().slice(0, 16);
      await page.getByLabel("方便到店开始时间（北京时间）").fill(beijing(start));
      await page.getByLabel("结束时间（北京时间）").fill(beijing(start + 3 * 3600_000));
      await page.getByRole("button", { name: "保存并选择图片" }).click();
      const card = page.locator("article").filter({ has: page.getByRole("heading", { name: draft.data.title }) });
      await expect(card.locator("details")).toHaveAttribute("open", "");
      await card.getByRole("button", { name: "添加现状照" }).click();
      await expect(card.getByText("现状照片（私有）")).toBeVisible();
      await card.getByRole("button", { name: "添加参考图" }).click();
      await expect(card.getByText("目标图", { exact: true })).toBeVisible();
      await expect(card.getByText(/现状照片仍需逐人授权/)).toBeVisible();
      console.log("Draft automatically opened image selection and attached synthetic photos.");
      return;
    }
    expect((await page.request.post("/api/marketplace/requests", { headers: { Origin: "http://localhost:3000" }, data: draft })).status()).toBe(200);
    if (process.env.E2E_MARKETPLACE_PHOTO === "1") {
      // A one-pixel synthetic image; never use a real person or daily account.
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=", "base64");
      for (const type of ["original", "reference"] as const) {
        const signed = await page.request.post("/api/r2/upload-url", { data: { type, mimeType: "image/png", size: png.length } });
        expect(signed.status()).toBe(200);
        const { uploadUrl, key } = await signed.json() as { uploadUrl: string; key: string };
        expect((await page.request.put(uploadUrl, { data: png, headers: { "Content-Type": "image/png" } })).ok()).toBeTruthy();
        expect((await page.request.post("/api/uploads/complete", { data: { type, key, mimeType: "image/png", size: png.length, width: 1, height: 1 } })).status()).toBe(200);
      }
    }
    await page.goto("/zh/requests", { waitUntil: "commit" });
    const request = page.locator("article").filter({ has: page.getByRole("heading", { name: "虚构测试剪发需求" }) });
    await expect(request).toBeVisible();
    if (process.env.E2E_MARKETPLACE_PHOTO === "1") {
      await request.getByText("选择已有图片").click();
      await request.getByRole("button", { name: "添加现状照" }).click();
      await expect(request.getByText("现状照片（私有）")).toBeVisible();
      await request.getByRole("button", { name: "添加参考图" }).click();
      await expect(request.getByText("目标图", { exact: true })).toBeVisible();
      await request.getByRole("checkbox", { name: /我同意将所选目标图/ }).check();
    }
    await request.getByRole("checkbox", { name: /我同意将以上文字/ }).check();
    await request.getByRole("button", { name: "发布测试需求" }).click();
    await expect(request.getByText("招募中")).toBeVisible();
    console.log("Disposable customer request published.");

    await stylist.goto("/zh/stylist/workbench", { waitUntil: "commit" });
    const card = stylist.locator("article").filter({ has: stylist.getByRole("heading", { name: "虚构测试剪发需求" }) });
    await expect(card).toBeVisible();
    if (process.env.E2E_MARKETPLACE_PHOTO === "1") {
      await card.getByRole("button", { name: "查看图片" }).click();
      await expect(card.getByRole("img", { name: "需求图片" })).toBeVisible();
      await expect.poll(() => card.getByRole("img", { name: "需求图片" }).first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      await card.getByRole("button", { name: "申请查看" }).click();
      await expect(card.getByText("等待顾客授权")).toBeVisible();
      await page.reload({ waitUntil: "commit" });
      await expect(request.getByText("申请查看现状照片")).toBeVisible();
      await request.getByRole("button", { name: "同意该理发师查看" }).click();
      await stylist.reload({ waitUntil: "commit" });
      await expect(card.getByRole("button", { name: "查看图片" })).toHaveCount(2);
      await card.getByRole("button", { name: "查看图片" }).last().click();
      await expect.poll(() => card.getByRole("img", { name: "需求图片" }).first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    await card.getByLabel("服务方案（至少 20 字）").fill("这是虚构测试方案，按照当前头发长度剪出容易打理的层次短发。");
    await card.getByLabel("可实现性判断").fill("可以实现");
    await card.getByLabel("建议调整").fill("现场确认长度");
    await card.getByLabel("包含项目", { exact: true }).fill("剪发");
    await card.getByLabel("不包含项目").fill("染发");
    await card.getByLabel("报价下限（元）").fill("100");
    await card.getByLabel("报价上限（元）").fill("100");
    await card.getByLabel("测试手机号（或填写微信）").fill("13800138000");
    await card.getByRole("checkbox", { name: /我愿意按此方案承接/ }).check();
    await card.getByRole("button", { name: "提交方案" }).click();
    await expect(card.getByText("方案已提交。")).toBeVisible();
    console.log("Disposable stylist offer submitted.");

    await request.getByRole("button", { name: "刷新方案" }).click();
    const offer = request.locator("article").filter({ has: page.getByRole("heading", { name: "测试理发师 · 虚构测试门店" }) });
    await expect(offer).toBeVisible();
    if (process.env.E2E_PORTFOLIO === "1") {
      const image = offer.getByRole("img", { name: "真人作品" });
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
      const imageUrl = await image.getAttribute("src");
      expect(imageUrl).toBeTruthy();
      await stylist.goto("/zh/stylist/profile", { waitUntil: "commit" });
      await stylist.getByRole("button", { name: "撤回授权并删除" }).click();
      await expect(stylist.getByRole("img", { name: "真人作品" })).toHaveCount(0);
      expect((await page.request.get(imageUrl!)).status()).toBe(404);
      console.log("Portfolio upload, review, customer display and revocation passed.");
      return;
    }
    await offer.getByRole("button", { name: "选择并核对联系方式" }).click();
    await offer.getByLabel("测试手机号（或填写微信）").fill("13900139000");
    await offer.getByRole("checkbox", { name: /我确认以上方案/ }).check();
    await offer.getByRole("button", { name: "确认方案并生成测试订单" }).click();
    const bookingLink = request.getByRole("link", { name: "查看测试订单" });
    await expect(bookingLink).toBeVisible();
    const href = await bookingLink.getAttribute("href");
    await bookingLink.click();
    await expect(page.getByText(/测试理发师 · 虚构测试门店/)).toBeVisible();
    await expect(page.getByText(/对方同意交换的联系方式：13800138000/)).toBeVisible();
    await stylist.goto(href!, { waitUntil: "commit" });
    await expect(stylist.getByText(/对方同意交换的联系方式：13900139000/)).toBeVisible();
    if (process.env.E2E_MARKETPLACE_PHOTO === "1") {
      await expect(stylist.getByText("现状照片：")).toBeVisible();
      await page.goto("/zh/requests", { waitUntil: "commit" });
      await request.getByRole("button", { name: "拒绝或撤销" }).click();
      await expect(request.getByText(/测试理发师 · 虚构测试门店 · 已撤销/)).toBeVisible();
      await stylist.reload({ waitUntil: "commit" });
      await expect(stylist.getByText("顾客未授权或已撤销")).toBeVisible();
    }
    expect((await admin.request.get(`/api/marketplace/bookings?id=${encodeURIComponent(href!.split("/").pop()!)}`)).status()).toBe(404);
    await page.goto(href!, { waitUntil: "commit" });
    await page.getByText("更新我的联系方式").click();
    await page.getByLabel("手机号", { exact: true }).fill("13600136000");
    await page.getByRole("checkbox", { name: /我同意向订单对方开放/ }).check();
    await page.getByRole("button", { name: "确认更新" }).click();
    await stylist.reload({ waitUntil: "commit" });
    await expect(stylist.getByText(/对方同意交换的联系方式：13600136000/)).toBeVisible();
    await page.getByRole("button", { name: "提出改约或方案变更" }).click();
    await page.getByRole("textbox", { name: "服务方案", exact: true }).fill("这是更新后的虚构测试方案，将服务内容调整为容易打理的短发造型。 ");
    await page.getByRole("button", { name: "提交变更" }).click();
    await expect(page.getByText("等待对方决定的变更")).toBeVisible();
    await stylist.reload({ waitUntil: "commit" });
    await expect(stylist.getByText("对方提出的变更")).toBeVisible();
    await stylist.getByRole("button", { name: "同意变更" }).click();
    await expect(stylist.getByText("对方提出的变更")).toHaveCount(0);
    await expect(stylist.getByText(/这是更新后的虚构测试方案/)).toBeVisible();
    await stylist.getByLabel("取消说明（选填，不要填写联系方式）").fill("测试时间调整");
    stylist.once("dialog", dialog => dialog.accept());
    const [cancelRequest] = await Promise.all([stylist.waitForRequest(request => request.url().includes("/api/marketplace/bookings") && request.method() === "POST" && request.postDataJSON().action === "cancel"), stylist.getByRole("button", { name: "取消订单" }).click()]);
    expect(cancelRequest.postDataJSON().note).toBe("测试时间调整");
    await expect(stylist.getByRole("button", { name: "取消订单" })).toHaveCount(0);
    await expect(stylist.getByText("取消说明：测试时间调整")).toBeVisible();
    await page.reload({ waitUntil: "commit" });
    await page.getByText("举报或屏蔽").click();
    await page.getByLabel("说明（选填，最多 500 字）").fill("虚构测试举报，仅用于验证处理流程。");
    await page.getByRole("button", { name: "提交举报" }).click();
    await expect(page.getByText("操作已提交。")).toBeVisible();
    await admin.reload({ waitUntil: "commit" });
    const report = admin.locator("article").filter({ hasText: "虚构测试举报，仅用于验证处理流程。" });
    await expect(report).toBeVisible();
    await report.getByLabel("处理结果").fill("测试处理完成");
    await report.getByRole("button", { name: "记录处理结果" }).click();
    await expect(report).toHaveCount(0);
    await page.goto("/zh/notifications", { waitUntil: "commit" });
    await expect(page.getByText("服务订单已取消")).toBeVisible();
  } finally { await stylistContext.close(); await adminContext.close(); }
});
