import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { createHmac } from "node:crypto";

const modules = { "../convex/_generated/server.js": () => import("../convex/_generated/server"), "../convex/hairRequests.ts": () => import("../convex/hairRequests"), "../convex/marketplaceMedia.ts": () => import("../convex/marketplaceMedia") };

test("private draft image associations enforce ownership, real image type, version and retry safety", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" });
  const { uploadId, otherUpload } = await t.run(async ctx => {
    const user = await ctx.db.insert("users", { clerkId: "owner", locale: "zh", credits: 0, createdAt: Date.now() });
    const otherUser = await ctx.db.insert("users", { clerkId: "other", locale: "zh", credits: 0, createdAt: Date.now() });
    return {
      uploadId: await ctx.db.insert("uploads", { userId: user, type: "original", r2Key: "uploads/user_owner/photo.jpg", mimeType: "image/jpeg", size: 100, createdAt: Date.now() }),
      otherUpload: await ctx.db.insert("uploads", { userId: otherUser, type: "reference", r2Key: "references/user_other/photo.jpg", mimeType: "image/jpeg", size: 100, createdAt: Date.now() }),
    };
  });
  const now = Date.now();
  const draft = await owner.mutation(api.hairRequests.save, { title: "Hair style request", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "I would like a practical shorter hairstyle with easy daily maintenance.", currentLength: "shoulder", unacceptableChanges: "no bleaching", availability: [{ start: now + 86400_000, end: now + 90000_000 }], adjacentAllowed: false, expectedVersion: 0, idempotencyKey: "request-key-00000001" });
  const requestId = (await t.run(async ctx => ctx.db.normalizeId("hairRequests", draft.requestId)))!;
  const args = { requestId, expectedVersion: 1, purpose: "target" as const, uploadId, idempotencyKey: "attach-key-000000001" };
  await expect(other.mutation(api.marketplaceMedia.attach, args)).rejects.toThrow("NOT_FOUND");
  await expect(owner.mutation(api.marketplaceMedia.attach, args)).rejects.toThrow("INVALID_MEDIA");
  await expect(owner.mutation(api.marketplaceMedia.attach, { ...args, uploadId: otherUpload })).rejects.toThrow("INVALID_MEDIA");
  const current = { ...args, purpose: "current" as const };
  const attached = await owner.mutation(api.marketplaceMedia.attach, current);
  expect(await owner.mutation(api.marketplaceMedia.attach, current)).toEqual(attached);
  await expect(owner.mutation(api.marketplaceMedia.attach, { ...current, idempotencyKey: "attach-key-000000002" })).rejects.toThrow("VERSION_CONFLICT");
  await expect(other.query(api.marketplaceMedia.mine, { requestId })).rejects.toThrow("NOT_FOUND");
  expect(await owner.query(api.marketplaceMedia.mine, { requestId })).toHaveLength(1);
  const mediaId = (await t.run(async ctx => ctx.db.normalizeId("requestMedia", attached.mediaId)))!;
  await expect(other.mutation(api.marketplaceMedia.detach, { mediaId, expectedVersion: 2, idempotencyKey: "detach-key-000000001" })).rejects.toThrow("NOT_FOUND");
  expect(await owner.mutation(api.marketplaceMedia.detach, { mediaId, expectedVersion: 2, idempotencyKey: "detach-key-000000001" })).toBe(3);
  expect(await owner.query(api.marketplaceMedia.mine, { requestId })).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.get(uploadId))).not.toBeNull();
});

test("only the photo owner can approve and revoke a specific eligible stylist request", async () => {
  vi.stubEnv("CONVEX_CLOUD_URL", "https://usable-quail-262.convex.cloud");
  vi.stubEnv("MARKETPLACE_DEV_TEXT_TEST", "1");
  vi.stubEnv("SHARING_SIGNING_SECRET", "test-signing-secret-at-least-32-characters");
  try {
    const t = convexTest(schema, modules), now = Date.now();
    const owner = t.withIdentity({ subject: "owner" }), stylist = t.withIdentity({ subject: "stylist" }), other = t.withIdentity({ subject: "other" });
    const mediaId = await t.run(async ctx => {
      const profileId = await ctx.db.insert("stylistProfiles", { owner: "stylist", status: "approved", accepting: true, visible: true, version: 1, createdAt: now, updatedAt: now });
      const approvedVersionId = await ctx.db.insert("stylistProfileVersions", { profileId, version: 1, name: "Stylist", salon: { name: "Salon", address: "Street", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, location: null }, services: ["cut"], specialties: ["cut"], introduction: "", portfolioIds: [], displayConsentAt: now, reviewStatus: "approved", submittedAt: now });
      await ctx.db.patch(profileId, { approvedVersionId });
      const requestId = await ctx.db.insert("hairRequests", { owner: "owner", title: "Hair style request", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "A practical shorter hairstyle with easy daily maintenance.", currentLength: "shoulder", unacceptableChanges: "no bleach", availability: [{ start: now + 86400_000, end: now + 90000_000 }], adjacentAllowed: false, status: "open", version: 1, expiresAt: now + 86400_000, createdAt: now, updatedAt: now });
      const user = await ctx.db.insert("users", { clerkId: "owner", locale: "zh", credits: 0, createdAt: now });
      const uploadId = await ctx.db.insert("uploads", { userId: user, type: "original", r2Key: "uploads/user_owner/photo.jpg", mimeType: "image/jpeg", size: 100, createdAt: now });
      return ctx.db.insert("requestMedia", { requestId, owner: "owner", uploadId, purpose: "current", active: true, createdAt: now, updatedAt: now });
    });
    const proof = (viewer: string) => ({ mediaId, issuedAt: now, signature: createHmac("sha256", "test-signing-secret-at-least-32-characters").update(`newself-marketplace-image-v1|${viewer}|${mediaId}|${now}`).digest("hex") });
    expect(await owner.query(api.marketplaceMedia.readKey, proof("owner"))).toBe("uploads/user_owner/photo.jpg");
    expect(await stylist.query(api.marketplaceMedia.readKey, proof("stylist"))).toBeNull();
    expect(await other.query(api.marketplaceMedia.readKey, proof("owner"))).toBeNull();
    await expect(other.mutation(api.marketplaceMedia.requestCurrent, { mediaId, idempotencyKey: "other-photo-key-000001" })).rejects.toThrow("NOT_FOUND");
    const id = await stylist.mutation(api.marketplaceMedia.requestCurrent, { mediaId, idempotencyKey: "photo-request-key-00001" });
    const grantId = (await t.run(async ctx => ctx.db.normalizeId("requestPhotoGrants", id)))!;
    await expect(other.mutation(api.marketplaceMedia.decideCurrent, { grantId, approve: true, idempotencyKey: "other-decision-key-001" })).rejects.toThrow("NOT_FOUND");
    await owner.mutation(api.marketplaceMedia.decideCurrent, { grantId, approve: true, idempotencyKey: "owner-decision-key-001" });
    expect((await t.run(ctx => ctx.db.get(grantId)))?.status).toBe("granted");
    expect(await stylist.query(api.marketplaceMedia.readKey, proof("stylist"))).toBe("uploads/user_owner/photo.jpg");
    expect(await other.query(api.marketplaceMedia.readKey, proof("other"))).toBeNull();
    await owner.mutation(api.marketplaceMedia.decideCurrent, { grantId, approve: false, idempotencyKey: "owner-revoke-key-00001" });
    expect((await t.run(ctx => ctx.db.get(grantId)))?.status).toBe("revoked");
    expect(await stylist.query(api.marketplaceMedia.readKey, proof("stylist"))).toBeNull();
    await expect(owner.mutation(api.marketplaceMedia.decideCurrent, { grantId, approve: true, idempotencyKey: "owner-decision-key-002" })).rejects.toThrow("PHOTO_REQUEST_EXPIRED");
  } finally { vi.unstubAllEnvs(); }
});

test("photo publication requires the development gate, valid source and separate target consent", async () => {
  vi.stubEnv("CONVEX_CLOUD_URL", "https://usable-quail-262.convex.cloud");
  vi.stubEnv("MARKETPLACE_DEV_TEXT_TEST", "1");
  try {
    const t = convexTest(schema, modules), now = Date.now(), owner = t.withIdentity({ subject: "owner" });
    const uploadId = await t.run(async ctx => {
      const user = await ctx.db.insert("users", { clerkId: "owner", locale: "zh", credits: 0, createdAt: now });
      return ctx.db.insert("uploads", { userId: user, type: "reference", r2Key: "references/user_owner/target.jpg", mimeType: "image/jpeg", size: 100, createdAt: now });
    });
    const saved = await owner.mutation(api.hairRequests.save, { title: "Hair style request", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "I would like a practical shorter hairstyle with easy daily maintenance.", currentLength: "shoulder", unacceptableChanges: "no bleach", availability: [{ start: now + 86400_000, end: now + 90000_000 }], adjacentAllowed: false, expectedVersion: 0, idempotencyKey: "photo-draft-key-000001" });
    const requestId = (await t.run(async ctx => ctx.db.normalizeId("hairRequests", saved.requestId)))!;
    await owner.mutation(api.marketplaceMedia.attach, { requestId, expectedVersion: 1, idempotencyKey: "photo-attach-key-00001", purpose: "target", uploadId });
    const publish = { requestId, expectedVersion: 2, audienceConsent: true, idempotencyKey: "photo-publish-key-0001" };
    await expect(owner.mutation(api.hairRequests.publish, publish)).rejects.toThrow("IMAGES_NOT_AVAILABLE");
    vi.stubEnv("MARKETPLACE_DEV_PHOTO_TEST", "1");
    await expect(owner.mutation(api.hairRequests.publish, publish)).rejects.toThrow("TARGET_CONSENT_REQUIRED");
    expect(await owner.mutation(api.hairRequests.publish, { ...publish, targetConsent: true })).toBe(3);
    const media = await t.run(ctx => ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", requestId)).first());
    expect(media?.displayConsentAt).toBeGreaterThan(0);
  } finally { vi.unstubAllEnvs(); }
});
