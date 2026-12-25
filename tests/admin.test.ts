import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { beijingDayStart, ESTIMATED_IMAGE_COST_USD, rangeStart, usageCost } from "../convex/admin";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/admin.ts": () => import("../convex/admin"),
};
const day = 86_400_000;

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-20T04:00:00Z")); vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "admin-user"); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

async function seed() {
  const t = convexTest(schema, modules), now = Date.now();
  const ids = await t.run(async (ctx) => {
    const hairstyleId = await ctx.db.insert("hairstyles", { slug: "french-bob", nameEn: "French Bob", nameZh: "法式波波头", gender: "female", category: "bob", length: "short", texture: [], maintenanceLevel: "low", requiresPerm: false, requiresColor: false, minHairLength: "short", recommendedFaceShapes: [], notRecommendedFaceShapes: [], recommendedDensity: [], recommendedTexture: [], referenceImages: [], promptTemplate: "x", active: true, createdAt: now });
    const buyer = await ctx.db.insert("users", { clerkId: "buyer", locale: "zh", credits: 0, createdAt: now - day });
    const browser = await ctx.db.insert("users", { clerkId: "browser", locale: "zh", credits: 0, createdAt: now - 40 * day });
    const uploadId = await ctx.db.insert("uploads", { userId: buyer, type: "original", r2Key: "originals/user_buyer/a.webp", mimeType: "image/webp", size: 1, createdAt: now - day });
    const analysis = { faceShape: "oval", recommendations: [{ styleSlug: "french-bob" }], look: { presentation: "feminine", color: { season: "autumn", seasonConfidence: "medium" }, makeup: { recommendations: [{ lookSlug: "korean-glow" }] } } };
    await ctx.db.insert("advisorSessions", { userId: buyer, uploadId, analysisJson: JSON.stringify(analysis), preferencesJson: "{}", locale: "zh", model: "m", promptVersion: "p", createdAt: now - day });
    const base = { userId: buyer, uploadId, provider: "openai", model: "gpt-image", promptVersion: "v1", creditsUsed: 1 };
    const hair = await ctx.db.insert("generations", { ...base, kind: "hair", hairstyleId, status: "completed", generationTimeMs: 40_000, createdAt: now - day });
    await ctx.db.insert("generations", { ...base, kind: "combo", hairstyleId, makeupLookSlug: "korean-glow", baseGenerationId: hair, status: "completed", generationTimeMs: 50_000, createdAt: now - 1000 });
    await ctx.db.insert("generations", { ...base, kind: "makeup", makeupLookSlug: "korean-glow", status: "failed", errorCode: "provider_error", generationTimeMs: 9_000, createdAt: now - 500 });
    const resultId = await ctx.db.insert("generationResults", { generationId: hair, r2Key: `generations/user_buyer/gen_${hair}_0.webp`, view: "front", selected: true, createdAt: now - day });
    await ctx.db.insert("previewReviews", { userId: buyer, resultId, verdict: "face_changed", createdAt: now - 100 });
    for (const [taskType, status, durationMs] of [["hair_try_on", "completed", 40_000], ["combo_try_on", "completed", 50_000], ["makeup_try_on", "failed", 9_000], ["hair_analysis", "completed", 8_000]] as const) {
      await ctx.db.insert("modelUsage", { userId: buyer, provider: "openai", model: "gpt-image", taskType, status, durationMs, createdAt: now - 1000 });
    }
    await ctx.db.insert("orders", { userId: buyer, provider: "wechat", outTradeNo: "nsAAAAAAAAAAAAAAAAAAAAAA", productId: "cny_popular", amount: 1990, currency: "CNY", credits: 30, status: "paid", paidAt: now - 200, expiresAt: now + day, createdAt: now - 300 });
    await ctx.db.insert("orders", { userId: browser, provider: "wechat", outTradeNo: "nsBBBBBBBBBBBBBBBBBBBBBB", productId: "cny_starter", amount: 990, currency: "CNY", credits: 12, status: "pending", expiresAt: now - 1, createdAt: now - day });
    return { buyer };
  });
  return { t, ids, admin: t.withIdentity({ subject: "admin-user" }), stranger: t.withIdentity({ subject: "buyer" }) };
}

test("only the admin account can read the dashboard", async () => {
  const { t, ids, admin, stranger } = await seed();
  expect(await admin.query(api.admin.isAdmin, {})).toBe(true);
  expect(await stranger.query(api.admin.isAdmin, {})).toBe(false);
  expect(await t.query(api.admin.isAdmin, {})).toBe(false);
  for (const call of [
    () => stranger.query(api.admin.overview, { range: "7d" }),
    () => stranger.query(api.admin.users, { paginationOpts: { numItems: 10, cursor: null } }),
    () => stranger.query(api.admin.user, { userId: ids.buyer }),
    () => stranger.query(api.admin.orders, {}),
    () => stranger.query(api.admin.generationStats, { range: "7d" }),
    () => t.query(api.admin.orders, {}),
  ]) await expect(call()).rejects.toThrow();
  vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "");
  await expect(admin.query(api.admin.orders, {})).rejects.toThrow("FORBIDDEN");
});

test("overview counts this range's sign-ups, previews, revenue and funnel", async () => {
  const { admin } = await seed();
  const data = await admin.query(api.admin.overview, { range: "7d" });
  expect(data.totals.signups).toBe(1);
  expect(data.totals.previews).toMatchObject({ hair: 1, combo: 1, makeup: 0 });
  expect(data.totals).toMatchObject({ uploads: 1, reports: 1, paidOrders: 1, revenue: { CNY: 1990, USD: 0 }, failed: 1, finished: 3 });
  expect(data.totals.aiCostUsd).toBeCloseTo(2 * ESTIMATED_IMAGE_COST_USD);
  expect(data.totals).toMatchObject({ aiCalls: 4, aiCallsWithRecordedCost: 0 });
  expect(data.funnel.map((step) => step.users)).toEqual([1, 1, 1, 1, 1, 1]);
  expect(data.daily).toHaveLength(7);
  expect(data.daily.reduce((sum, row) => sum + row.revenue.CNY, 0)).toBe(1990);
  expect(data.allTime).toMatchObject({ users: 2, payingUsers: 1, revenue: { CNY: 1990, USD: 0 } });
  expect((await admin.query(api.admin.overview, { range: "today" })).totals.signups).toBe(0);
});

test("user detail, orders and generation stats give the admin the full picture", async () => {
  const { admin, ids } = await seed();
  const user = await admin.query(api.admin.user, { userId: ids.buyer });
  expect(user?.uploads[0].r2Key).toBe("originals/user_buyer/a.webp");
  expect(user?.reports[0].summary).toMatchObject({ season: "autumn", presentation: "feminine", makeupSlugs: ["korean-glow"], hairSlugs: ["french-bob"] });
  expect(user?.generations.map((generation) => generation.type)).toEqual(["makeup", "combo", "hair"]);
  expect(user?.generations[2].results[0]).toMatchObject({ view: "front", verdict: "face_changed" });

  const list = await admin.query(api.admin.users, { paginationOpts: { numItems: 10, cursor: null } });
  expect(list.page.find((row) => row.userId === ids.buyer)).toMatchObject({ reports: 1, previews: 2, spent: { CNY: 1990, USD: 0 } });

  const orders = await admin.query(api.admin.orders, {});
  expect(orders.summary).toMatchObject({ revenue: { CNY: 1990, USD: 0 }, paidOrders: 1, payingUsers: 1, repeatUsers: 0, averageOrder: { CNY: 1990, USD: 0 } });
  expect(orders.orders.map((order) => order.status).sort()).toEqual(["expired", "paid"]);

  const stats = await admin.query(api.admin.generationStats, { range: "7d" });
  expect(stats.tasks.find((task) => task.taskType === "makeup_try_on")).toMatchObject({ completed: 0, failed: 1, costUsd: 0 });
  expect(stats.tasks.find((task) => task.taskType === "hair_analysis")?.costUsd).toBe(0);
  expect(stats.tasks.find((task) => task.taskType === "hair_try_on")).toMatchObject({ recorded: 0 });
  expect(stats.failures[0]).toMatchObject({ type: "makeup", errorCode: "provider_error", nameZh: "韩系水光" });
  expect(stats.verdicts).toEqual([{ type: "hair", usable: 0, face_changed: 1, hair_unrealistic: 0 }]);
  expect(stats.worstStyles[0]).toMatchObject({ nameZh: "法式波波头", problems: 1 });
});

test("ranges start at Beijing midnight and recorded costs win over the estimate", () => {
  const now = Date.parse("2026-12-20T04:00:00Z");
  expect(new Date(beijingDayStart(now)).toISOString()).toBe("2026-12-19T16:00:00.000Z");
  expect(rangeStart("7d", now)).toBe(beijingDayStart(now) - 6 * day);
  expect(usageCost({ taskType: "hair_try_on", status: "completed", estimatedCostUsd: 0.2 })).toBe(0.2);
  expect(usageCost({ taskType: "hair_try_on", status: "failed" })).toBe(0);
});

test("manual credit grants are recorded once per reference and reject bad input", async () => {
  const { t, ids } = await seed();
  const grant = { clerkId: "buyer", credits: 100, reference: "test-account" };
  expect(await t.mutation(internal.admin.grantCredits, grant)).toEqual({ granted: true, gift: 103, paid: 0 });
  expect(await t.mutation(internal.admin.grantCredits, grant)).toEqual({ granted: false, gift: 103, paid: 0 });
  const entries = await t.run((ctx) => ctx.db.query("creditTransactions").withIndex("by_user", (q) => q.eq("userId", ids.buyer)).collect());
  expect(entries.filter((entry) => entry.reason === "adjustment")).toMatchObject([{ bucket: "gift", amount: 100, idempotencyKey: "adjustment:test-account" }]);
  for (const credits of [0, -5, 1.5, 501]) await expect(t.mutation(internal.admin.grantCredits, { ...grant, credits, reference: "bad" })).rejects.toThrow("Credits must be");
  await expect(t.mutation(internal.admin.grantCredits, { ...grant, reference: " " })).rejects.toThrow("reference is required");
  await expect(t.mutation(internal.admin.grantCredits, { ...grant, clerkId: "nobody" })).rejects.toThrow("USER_NOT_FOUND");
});

test("only the admin can gift credits from the dashboard, and a retry adds nothing", async () => {
  const { t, ids, admin, stranger } = await seed();
  const gift = { userId: ids.buyer, credits: 30, requestId: "request-1" };
  await expect(t.mutation(api.admin.giftCredits, gift)).rejects.toThrow();
  await expect(stranger.mutation(api.admin.giftCredits, gift)).rejects.toThrow("FORBIDDEN");
  expect(await admin.mutation(api.admin.giftCredits, gift)).toEqual({ granted: true, gift: 33, paid: 0 });
  expect(await admin.mutation(api.admin.giftCredits, gift)).toEqual({ granted: false, gift: 33, paid: 0 });
  expect(await admin.mutation(api.admin.giftCredits, { ...gift, requestId: "request-2" })).toEqual({ granted: true, gift: 63, paid: 0 });
  await expect(admin.mutation(api.admin.giftCredits, { ...gift, credits: 501, requestId: "request-3" })).rejects.toThrow("Credits must be");
  await t.run((ctx) => ctx.db.patch(ids.buyer, { deleting: true }));
  await expect(admin.mutation(api.admin.giftCredits, { ...gift, requestId: "request-4" })).rejects.toThrow("USER_NOT_FOUND");
});

test("dollar and yuan revenue are never added together", async () => {
  const { t, admin, ids } = await seed(), now = Date.now();
  await t.run((ctx) => ctx.db.insert("orders", { userId: ids.buyer, provider: "stripe", outTradeNo: "nsCCCCCCCCCCCCCCCCCCCCCC", productId: "usd_starter", amount: 499, currency: "USD", credits: 30, status: "paid", paidAt: now - 100, expiresAt: now + day, createdAt: now - 200 }));
  const both = { CNY: 1990, USD: 499 };
  const overview = await admin.query(api.admin.overview, { range: "7d" });
  expect(overview.totals.revenue).toEqual(both);
  expect(overview.daily.at(-1)?.revenue).toEqual(both);
  const orders = await admin.query(api.admin.orders, {});
  expect(orders.summary).toMatchObject({ revenue: both, averageOrder: both });
  expect(orders.summary.products.find((row) => row.productId === "usd_starter")).toMatchObject({ currency: "USD", revenue: 499 });
  const users = await admin.query(api.admin.users, { paginationOpts: { numItems: 10, cursor: null } });
  expect(users.page.find((row) => row.userId === ids.buyer)?.spent).toEqual(both);
});
