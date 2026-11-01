import { createHmac } from "node:crypto";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
const modules = { "../convex/_generated/server.js": () => import("../convex/_generated/server"), "../convex/marketplacePortfolio.ts": () => import("../convex/marketplacePortfolio"), "../convex/marketplaceProfiles.ts": () => import("../convex/marketplaceProfiles"), "../convex/privacy.ts": () => import("../convex/privacy"), "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup") };
const secret = "test-portfolio-secret-at-least-32-chars";
const signature = (s: string) => createHmac("sha256", secret).update(s).digest("hex");
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-30T00:00:00Z")); vi.stubEnv("SHARING_SIGNING_SECRET", secret); vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "admin"); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
async function setup() {
  const t = convexTest(schema, modules), now = Date.now(), key = "portfolios/user_stylist/portfolio_123.png";
  const owner = t.withIdentity({ subject: "stylist" }), other = t.withIdentity({ subject: "other" }), admin = t.withIdentity({ subject: "admin" });
  await t.run(ctx => ctx.db.insert("mediaObjects", { clerkId: "stylist", r2Key: key, origin: "registered", createdAt: now, expiresAt: now + 86400_000 }));
  const base = { key, mimeType: "image/png", size: 10, width: 20, height: 30, kind: "real" as const, consent: true, issuedAt: now };
  const proof = signature(JSON.stringify(["newself-portfolio-register-v1", "stylist", key, base.mimeType, base.size, base.width, base.height, base.kind, base.consent, now]));
  const assetId = await owner.mutation(api.marketplacePortfolio.register, { ...base, signature: proof });
  const salon = { name: "Salon", address: "Street", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, location: null };
  const profileId = await t.run(async ctx => {
    const profile = await ctx.db.insert("stylistProfiles", { owner: "stylist", status: "pending", accepting: false, visible: false, version: 1, createdAt: now, updatedAt: now });
    const pendingVersionId = await ctx.db.insert("stylistProfileVersions", { profileId: profile, version: 1, name: "Stylist", salon, services: ["cut"], specialties: ["cut"], introduction: "", portfolioIds: [assetId], displayConsentAt: now, reviewStatus: "pending", submittedAt: now });
    await ctx.db.patch(profile, { pendingVersionId }); return profile;
  });
  const read = (identity: typeof owner, id = assetId) => identity.query(api.marketplacePortfolio.readKey, { assetId: id, issuedAt: Date.now(), signature: signature(`newself-portfolio-read-v1|${identity === owner ? "stylist" : identity === admin ? "admin" : "other"}|${id}|${Date.now()}`) });
  return { t, owner, other, admin, now, key, assetId, profileId, read, base, proof };
}
test("portfolio requires server proof, ownership and explicit consent", async () => {
  const { owner, other, base, proof, assetId } = await setup();
  expect(await owner.mutation(api.marketplacePortfolio.register, { ...base, signature: proof })).toBe(assetId);
  await expect(other.mutation(api.marketplacePortfolio.register, { ...base, signature: proof })).rejects.toThrow();
  await expect(owner.mutation(api.marketplacePortfolio.register, { ...base, consent: false, signature: proof })).rejects.toThrow();
  await expect(owner.mutation(api.marketplacePortfolio.register, { ...base, width: 999, signature: proof })).rejects.toThrow();
});
test("pending images are private to owner and reviewer; approved display and revocation are enforced", async () => {
  const { t, owner, other, admin, key, assetId, profileId, read } = await setup();
  expect(await read(owner)).toBe(key); expect(await read(admin)).toBe(key); expect(await read(other)).toBeNull();
  await t.run(async ctx => { const p = (await ctx.db.get(profileId))!; await ctx.db.patch(p.pendingVersionId!, { reviewStatus: "approved" }); await ctx.db.patch(profileId, { status: "approved", visible: true, approvedVersionId: p.pendingVersionId, pendingVersionId: undefined }); });
  expect(await read(other)).toBe(key);
  const blockId = await t.run(ctx => ctx.db.insert("marketplaceBlocks", { blocker: "stylist", blocked: "other", createdAt: Date.now() }));
  expect(await read(other)).toBeNull();
  await t.run(ctx => ctx.db.delete(blockId));
  await expect(other.mutation(api.marketplacePortfolio.revoke, { assetId })).rejects.toThrow();
  await owner.mutation(api.marketplacePortfolio.revoke, { assetId });
  expect(await read(other)).toBeNull(); expect(await read(owner)).toBeNull();
  expect((await t.run(ctx => ctx.db.query("mediaDeletions").collect())).map(row => row.r2Key)).toContain(key);
});
test("reviewed or draft references retain the object; account deletion queues it", async () => {
  const { t, owner, key, assetId } = await setup();
  vi.advanceTimersByTime(2 * 86400_000);
  await t.mutation(internal.privacy.expire, {});
  expect(await t.run(ctx => ctx.db.get(assetId))).not.toBeNull();
  expect(await t.run(ctx => ctx.db.query("mediaDeletions").collect())).toHaveLength(0);
  await owner.mutation(api.privacy.erase, { scope: "account" });
  expect(await t.run(ctx => ctx.db.get(assetId))).toBeNull();
  expect((await t.run(ctx => ctx.db.query("mediaDeletions").collect())).map(row => row.r2Key)).toContain(key);
});
test("deleting all media removes portfolio references and queues the object", async () => {
  const { t, owner, key, assetId, read } = await setup();
  await owner.mutation(api.privacy.erase, { scope: "media" });
  expect(await t.run(ctx => ctx.db.get(assetId))).toBeNull();
  expect(await read(owner)).toBeNull();
  expect((await t.run(ctx => ctx.db.query("mediaDeletions").collect())).map(row => row.r2Key)).toContain(key);
});

test("profile versions reject foreign images, duplicates and more than six", async () => {
  const { t, owner, other, assetId } = await setup();
  await t.run(async ctx => {
    const profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", "stylist")).unique();
    await ctx.db.patch(profile!._id, { pendingVersionId: undefined, status: "draft" });
    await ctx.db.insert("stylistApplications", { clerkId: "stylist", name: "Stylist", phone: "13800138000", wechat: "", provinceCode: "31", cityCode: "3101", districtCode: "310104", city: "Shanghai", district: "Xuhui", salon: "Salon", address: "Street", location: { latitude: 31.2, longitude: 121.4, coordinateSystem: "WGS84", source: "map", confirmedAt: Date.now() }, experienceYears: 5, specialties: ["cut"], portfolioUrl: "", introduction: "", consent: true, consentVersion: "v1", consentAt: Date.now(), status: "received", createdAt: Date.now() });
  });
  await t.run(async ctx => { const application = await ctx.db.query("stylistApplications").withIndex("by_clerk_id", q => q.eq("clerkId", "stylist")).unique(); const { _id, _creationTime, ...fields } = application!; void [_id, _creationTime]; await ctx.db.insert("stylistApplications", { ...fields, clerkId: "other" }); });
  const args = { name: "Stylist", services: ["cut" as const], specialties: ["cut"], introduction: "", consent: true, expectedVersion: 1, idempotencyKey: "portfolio-profile-test-001" };
  await expect(owner.mutation(api.marketplaceProfiles.saveDraft, { ...args, portfolioIds: [assetId, assetId] })).rejects.toThrow("INVALID_PROFILE");
  await expect(owner.mutation(api.marketplaceProfiles.saveDraft, { ...args, portfolioIds: Array(7).fill(assetId) })).rejects.toThrow("INVALID_PROFILE");
  await expect(other.mutation(api.marketplaceProfiles.saveDraft, { ...args, expectedVersion: 0, portfolioIds: [assetId] })).rejects.toThrow("INVALID_PROFILE");
  await owner.mutation(api.marketplaceProfiles.saveDraft, { ...args, portfolioIds: [assetId] });
  expect((await owner.query(api.marketplaceProfiles.mine, {}))?.draft?.portfolioIds).toEqual([assetId]);
});
