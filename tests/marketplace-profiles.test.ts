import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/marketplaceProfiles.ts": () => import("../convex/marketplaceProfiles"),
  "../convex/stylistApplications.ts": () => import("../convex/stylistApplications"),
  "../convex/privacy.ts": () => import("../convex/privacy"),
  "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup"),
};
const application = { name: "Applicant", phone: "13800138000", wechat: "private-wechat", provinceCode: "31", cityCode: "3101", districtCode: "310104", salon: "Test salon", address: "Test street", location: { latitude: 31.2, longitude: 121.4, coordinateSystem: "WGS84" as const, source: "map" as const }, experienceYears: 5, specialties: ["cut"], portfolioUrl: "", introduction: "Private application", consent: true };
const draft = { name: "Public name", services: ["cut" as const], specialties: ["cut"], introduction: "Public introduction", consent: true, expectedVersion: 0, idempotencyKey: "save-draft-key-0001" };
beforeEach(() => vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "admin"));
afterEach(() => vi.unstubAllEnvs());

test("private application never creates a profile and explicit consent is required", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "stylist" });
  await owner.mutation(api.stylistApplications.submit, application);
  expect(await owner.query(api.marketplaceProfiles.mine, {})).toBeNull();
  await expect(owner.mutation(api.marketplaceProfiles.saveDraft, { ...draft, consent: false })).rejects.toThrow("INVALID_PROFILE");
  await expect(t.withIdentity({ subject: "other" }).mutation(api.marketplaceProfiles.saveDraft, draft)).rejects.toThrow("CONFIRMED_SALON_REQUIRED");
  await expect(t.query(api.marketplaceProfiles.mine, {})).rejects.toThrow("UNAUTHENTICATED");
  await owner.mutation(api.marketplaceProfiles.saveDraft, draft);
  const result = await owner.query(api.marketplaceProfiles.mine, {});
  expect(result?.draft).toMatchObject({ name: "Public name", introduction: "Public introduction" });
  expect(JSON.stringify(result)).not.toContain(application.phone);
  expect(JSON.stringify(result)).not.toContain(application.wechat);
});

test("review, approval and edits preserve the approved version; third parties cannot review", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "stylist" }), admin = t.withIdentity({ subject: "admin" });
  await owner.mutation(api.stylistApplications.submit, application);
  expect(await owner.mutation(api.marketplaceProfiles.saveDraft, draft)).toBe(1);
  expect(await owner.mutation(api.marketplaceProfiles.saveDraft, draft)).toBe(1);
  await owner.mutation(api.marketplaceProfiles.submit, { expectedVersion: 1, idempotencyKey: "submit-draft-key-001" });
  const pending = (await owner.query(api.marketplaceProfiles.mine, {}))!;
  const review = { profileId: pending.profile._id, versionId: pending.pending!._id, decision: "approved" as const, reason: "checked", expectedVersion: 2, idempotencyKey: "review-draft-key-001" };
  await expect(owner.mutation(api.marketplaceProfiles.review, review)).rejects.toThrow("FORBIDDEN");
  expect(await admin.mutation(api.marketplaceProfiles.review, review)).toBe(3);
  expect(await admin.mutation(api.marketplaceProfiles.review, review)).toBe(3);
  await owner.mutation(api.marketplaceProfiles.saveDraft, { ...draft, name: "Updated", expectedVersion: 3, idempotencyKey: "save-second-key-0001" });
  const current = (await owner.query(api.marketplaceProfiles.mine, {}))!;
  expect(current.approved?.name).toBe("Public name");
  expect(current.draft?.name).toBe("Updated");
  expect(await t.withIdentity({ subject: "other" }).query(api.marketplaceProfiles.mine, {})).toBeNull();
  expect(await t.withIdentity({ subject: "other" }).query(api.marketplaceProfiles.publicProfile, { profileId: current.profile._id })).toBeNull();
  expect(await t.run(ctx => ctx.db.query("notifications").collect())).toHaveLength(1);
});

test("suspension, stale versions and deletion prevent use of the profile", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "stylist" }), admin = t.withIdentity({ subject: "admin" });
  await owner.mutation(api.stylistApplications.submit, application);
  await owner.mutation(api.marketplaceProfiles.saveDraft, draft);
  const profile = (await owner.query(api.marketplaceProfiles.mine, {}))!.profile;
  await expect(owner.mutation(api.marketplaceProfiles.setAvailability, { accepting: true, visible: true, expectedVersion: 1, idempotencyKey: "availability-key-001" })).rejects.toThrow("NOT_APPROVED");
  await admin.mutation(api.marketplaceProfiles.suspend, { profileId: profile._id, reason: "review", expectedVersion: 1, idempotencyKey: "suspension-key-0001" });
  await expect(owner.mutation(api.marketplaceProfiles.submit, { expectedVersion: 1, idempotencyKey: "submit-stale-key-01" })).rejects.toThrow("VERSION_CONFLICT");
  await expect(owner.mutation(api.marketplaceProfiles.submit, { expectedVersion: 2, idempotencyKey: "submit-fresh-key-01" })).rejects.toThrow("PROFILE_SUSPENDED");
  await owner.mutation(api.privacy.erase, { scope: "account" });
  expect(await t.run(ctx => ctx.db.query("stylistProfiles").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("stylistProfileVersions").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("notifications").collect())).toHaveLength(0);
});
