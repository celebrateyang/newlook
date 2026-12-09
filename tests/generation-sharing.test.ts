import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { quotaErrorResponse } from "../src/lib/generations/quota";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/generations.ts": () => import("../convex/generations"),
  "../convex/shares.ts": () => import("../convex/shares"),
};
const provider = { provider: "openai", model: "test", promptVersion: "test" };

async function setup() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "owner" });
  const other = t.withIdentity({ subject: "other" });
  await t.run(async ctx => {
    const userId = await ctx.db.insert("users", { clerkId: "owner", locale: "en", credits: 0, createdAt: Date.now() });
    for (const type of ["original", "reference", "side"] as const) await ctx.db.insert("uploads", { userId, type, r2Key: `${type}-key`, mimeType: "image/jpeg", size: 100, createdAt: Date.now() });
  });
  return { t, owner, other };
}

async function savedResult() {
  const context = await setup();
  const generationId = await context.owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider });
  await context.owner.mutation(api.generations.complete, { generationId, r2Keys: [`generations/user_owner/gen_${generationId}_front.webp`], durationMs: 100 });
  const data = await context.owner.query(api.generations.getMine, { generationId });
  return { ...context, generationId, resultId: data!.results[0]._id };
}

afterEach(() => vi.restoreAllMocks());

test("parallel generation requests cannot spend more than the free allowance", async () => {
  const { owner } = await setup();
  const outcomes = await Promise.allSettled(Array.from({ length: 6 }, () => owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider })));
  expect(outcomes.filter(item => item.status === "fulfilled")).toHaveLength(4);
  const blocked = outcomes.find(item => item.status === "rejected");
  const response = quotaErrorResponse(blocked?.status === "rejected" ? blocked.reason : null);
  expect(response?.status).toBe(402);
  expect(Number(response?.headers.get("Retry-After"))).toBeGreaterThan(0);
  expect(await response?.json()).toMatchObject({ code: "NO_GENERATION_CREDITS" });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { used: 1, remaining: 0 }, gift: 0, remaining: 0 });
});

test("source images cannot be registered as shareable generated results", async () => {
  const { owner } = await setup();
  const generationId = await owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider });
  await expect(owner.mutation(api.generations.complete, { generationId, r2Keys: ["uploads/user_owner/original_photo.jpg"], durationMs: 1 })).rejects.toThrow("Invalid generation completion");
});

test("new accounts get one daily and three welcome generations, independent per account", async () => {
  const { t, owner, other } = await setup();
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 1 }, gift: 3, paid: 0, remaining: 4 });
  for (let i = 0; i < 4; i++) await owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider });
  await expect(owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider })).rejects.toThrow("NO_GENERATION_CREDITS");
  await t.run(async ctx => {
    const userId = await ctx.db.insert("users", { clerkId: "other", locale: "en", credits: 0, createdAt: Date.now() });
    await ctx.db.insert("uploads", { userId, type: "original", r2Key: "other-key", mimeType: "image/jpeg", size: 100, createdAt: Date.now() });
  });
  await other.mutation(api.generations.start, { uploadKey: "other-key", styleSlug: "french-bob", ...provider });
  expect(await other.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 0 }, gift: 3, remaining: 3 });
});

test("try-on, reference and side share credits, and failures are refunded to their bucket", async () => {
  const { owner, generationId } = await savedResult();
  await owner.mutation(api.generations.startSide, { generationId, uploadKey: "side-key" });
  const referenceId = await owner.mutation(api.generations.startReference, { uploadKey: "original-key", referenceUploadKey: "reference-key", ...provider });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { used: 1 }, gift: 1, remaining: 1 });
  await owner.mutation(api.generations.fail, { generationId: referenceId, durationMs: 100, errorCode: "test_failure" });
  await owner.mutation(api.generations.fail, { generationId: referenceId, durationMs: 100, errorCode: "test_failure" });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ gift: 2, remaining: 2 });
  await expect(owner.mutation(api.generations.startSide, { generationId, uploadKey: "original-key" })).rejects.toThrow("Side upload not found");
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ remaining: 2 });
});

test("a failed side generation is refunded once, but a saved one cannot be refunded", async () => {
  const { owner, generationId } = await savedResult();
  const failed = await owner.mutation(api.generations.startSide, { generationId, uploadKey: "side-key" });
  expect(await owner.mutation(api.generations.refundSide, { creditEntryId: failed })).toBe(true);
  expect(await owner.mutation(api.generations.refundSide, { creditEntryId: failed })).toBe(false);
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ gift: 3 });
  await expect(owner.mutation(api.generations.appendSideResult, { generationId, uploadKey: "side-key", creditEntryId: failed, r2Key: `generations/user_owner/gen_${generationId}_side_x.webp`, durationMs: 1 })).rejects.toThrow("Credit reservation not found");
  const saved = await owner.mutation(api.generations.startSide, { generationId, uploadKey: "side-key" });
  await owner.mutation(api.generations.appendSideResult, { generationId, uploadKey: "side-key", creditEntryId: saved, r2Key: `generations/user_owner/gen_${generationId}_side_y.webp`, durationMs: 1 });
  expect(await owner.mutation(api.generations.refundSide, { creditEntryId: saved })).toBe(false);
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ gift: 2 });
});

test("the daily free generation resets at Beijing midnight and counts same-day legacy generations", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-02T15:59:59Z"));
  const { t, owner } = await setup();
  await t.run(async ctx => {
    const user = (await ctx.db.query("users").first())!;
    const upload = (await ctx.db.query("uploads").first())!;
    const hairstyleId = await ctx.db.insert("hairstyles", { slug: "legacy", nameEn: "Legacy", nameZh: "旧", gender: "unisex", category: "test", length: "short", texture: [], maintenanceLevel: "low", requiresPerm: false, requiresColor: false, minHairLength: "short", recommendedFaceShapes: [], notRecommendedFaceShapes: [], recommendedDensity: [], recommendedTexture: [], referenceImages: [], promptTemplate: "legacy", active: true, createdAt: Date.now() });
    await ctx.db.insert("generations", { userId: user._id, uploadId: upload._id, hairstyleId, ...provider, status: "completed", creditsUsed: 0, createdAt: Date.now() });
  });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 0 }, gift: 3 });
  await owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 0 }, gift: 2 });
  now.mockReturnValue(Date.parse("2026-10-02T16:00:00Z"));
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 1 }, resetAt: Date.parse("2026-10-03T16:00:00Z") });
  await owner.mutation(api.generations.start, { uploadKey: "original-key", styleSlug: "french-bob", ...provider });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 0 }, gift: 2 });
});

test("saved side results survive reload and replacement preserves the front view", async () => {
  const { owner, other, generationId, resultId } = await savedResult();
  const sideArgs = { generationId, uploadKey: "side-key", durationMs: 100 };
  const firstKey = `generations/user_owner/gen_${generationId}_side_first.webp`;
  const otherEntry = await owner.mutation(api.generations.startSide, { generationId, uploadKey: "side-key" });
  await expect(other.mutation(api.generations.appendSideResult, { ...sideArgs, creditEntryId: otherEntry, r2Key: firstKey })).rejects.toThrow("ownership");
  const firstEntry = await owner.mutation(api.generations.startSide, { generationId, uploadKey: "side-key" });
  await owner.mutation(api.generations.appendSideResult, { ...sideArgs, creditEntryId: firstEntry, r2Key: firstKey });
  const firstReload = await owner.query(api.generations.getMine, { generationId });
  expect(firstReload!.results.find(result => result.view === "side")?.r2Key).toBe(firstKey);
  const replacementKey = `generations/user_owner/gen_${generationId}_side_replacement.webp`;
  const replacementEntry = await owner.mutation(api.generations.startSide, { generationId, uploadKey: "side-key" });
  const replacementId = await owner.mutation(api.generations.appendSideResult, { ...sideArgs, creditEntryId: replacementEntry, r2Key: replacementKey });
  const reload = await owner.query(api.generations.getMine, { generationId });
  expect(reload!.results).toHaveLength(2);
  expect(reload!.results.find(result => result.view === "front")?._id).toBe(resultId);
  expect(reload!.results.find(result => result.view === "side")).toMatchObject({ _id: replacementId, r2Key: replacementKey });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ remaining: 0 });
});

test("sharing requires ownership, exposes only output and revokes old tokens", async () => {
  const { t, owner, other, resultId } = await savedResult();
  const token = "a".repeat(48);
  expect(await t.query(api.shares.publicResult, { token })).toBeNull();
  await expect(other.mutation(api.shares.enable, { resultId, token })).rejects.toThrow("Result not found");
  await owner.mutation(api.shares.enable, { resultId, token });
  const publicData = await t.query(api.shares.publicResult, { token });
  expect(Object.keys(publicData!).sort()).toEqual(["average", "count", "name", "nameZh", "r2Key"]);
  await expect(other.mutation(api.shares.disable, { resultId })).rejects.toThrow("Result not found");
  await owner.mutation(api.shares.disable, { resultId });
  expect(await t.query(api.shares.publicResult, { token })).toBeNull();
  await owner.mutation(api.shares.enable, { resultId, token: "b".repeat(48) });
  expect(await t.query(api.shares.publicResult, { token })).toBeNull();
  expect(await t.query(api.shares.publicResult, { token: "b".repeat(48) })).not.toBeNull();
});

test("ratings require login, reject self-votes and update instead of duplicating", async () => {
  const { t, owner, other, resultId } = await savedResult();
  const token = "a".repeat(48);
  await owner.mutation(api.shares.enable, { resultId, token });
  await expect(t.mutation(api.shares.rate, { token, score: 5 })).rejects.toThrow("Unauthenticated");
  await expect(owner.mutation(api.shares.rate, { token, score: 5 })).rejects.toThrow("Ask a friend");
  await expect(other.mutation(api.shares.rate, { token, score: 6 })).rejects.toThrow("Choose a score");
  expect(await other.mutation(api.shares.rate, { token, score: 5 })).toMatchObject({ count: 1, average: 5 });
  expect(await other.mutation(api.shares.rate, { token, score: 3 })).toMatchObject({ count: 1, average: 3 });
  const friend = t.withIdentity({ subject: "friend" });
  expect(await friend.mutation(api.shares.rate, { token, score: 5 })).toMatchObject({ count: 2, average: 4 });
  await owner.mutation(api.shares.disable, { resultId });
  await expect(other.mutation(api.shares.rate, { token, score: 2 })).rejects.toThrow("Share unavailable");
});
