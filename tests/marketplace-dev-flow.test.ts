import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/hairRequests.ts": () => import("../convex/hairRequests"),
  "../convex/stylistOffers.ts": () => import("../convex/stylistOffers"),
  "../convex/serviceBookings.ts": () => import("../convex/serviceBookings"),
  "../convex/bookingLifecycle.ts": () => import("../convex/bookingLifecycle"),
};
beforeEach(() => { vi.stubEnv("CONVEX_CLOUD_URL", "https://usable-quail-262.convex.cloud"); vi.stubEnv("MARKETPLACE_DEV_TEXT_TEST", "1"); });
afterEach(() => vi.unstubAllEnvs());

test("development text flow keeps ownership, explicit consent and contact isolation", async () => {
  const t = convexTest(schema, modules), now = Date.now(), start = now + 3 * 86400_000;
  const customer = t.withIdentity({ subject: "test-customer" }), stylist = t.withIdentity({ subject: "test-stylist" }), other = t.withIdentity({ subject: "test-other" });
  await t.run(async ctx => {
    const profileId = await ctx.db.insert("stylistProfiles", { owner: "test-stylist", status: "approved", accepting: true, visible: true, version: 1, createdAt: now, updatedAt: now });
    const approvedVersionId = await ctx.db.insert("stylistProfileVersions", { profileId, version: 1, name: "Test stylist", salon: { name: "Test salon", address: "Test street", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, location: null }, services: ["cut"], specialties: ["cut"], introduction: "", portfolioIds: [], displayConsentAt: now, reviewStatus: "approved", submittedAt: now });
    await ctx.db.patch(profileId, { approvedVersionId });
  });
  const draft = await customer.mutation(api.hairRequests.save, { title: "Fictional haircut request", description: "A fictional request for a practical haircut with a simple routine.", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], currentLength: "shoulder", unacceptableChanges: "no color", availability: [{ start, end: start + 3 * 3600_000 }], adjacentAllowed: false, expectedVersion: 0, idempotencyKey: "dev-draft-key-000001" });
  const requestId = (await t.run(async ctx => ctx.db.normalizeId("hairRequests", draft.requestId)))!;
  await expect(customer.mutation(api.hairRequests.publish, { requestId, expectedVersion: 1, audienceConsent: false, idempotencyKey: "dev-publish-no-consent" })).rejects.toThrow("INVALID_REQUEST");
  await customer.mutation(api.hairRequests.publish, { requestId, expectedVersion: 1, audienceConsent: true, idempotencyKey: "dev-publish-key-00001" });
  expect((await stylist.query(api.hairRequests.discover, { cityCode: "3101", paginationOpts: { cursor: null, numItems: 20 } })).page).toHaveLength(1);
  await expect(other.query(api.hairRequests.discover, { cityCode: "3101", paginationOpts: { cursor: null, numItems: 20 } })).rejects.toThrow("NOT_ELIGIBLE");
  const offer = await stylist.mutation(api.stylistOffers.submit, { requestId, expectedRequestVersion: 2, expectedOfferVersion: 0, plan: { description: "A fictional haircut plan with clear service details.", feasibility: "possible", adjustments: "confirm length", included: "cut", excluded: "color", start, durationMinutes: 60, price: { type: "fixed", minFen: 10000, maxFen: 10000 } }, contact: { phone: "13800138000" }, consent: true, idempotencyKey: "dev-offer-key-0000001" });
  const offerId = (await t.run(async ctx => ctx.db.normalizeId("stylistOffers", offer.offerId)))!;
  await expect(other.query(api.stylistOffers.forRequest, { requestId, paginationOpts: { cursor: null, numItems: 20 } })).rejects.toThrow("NOT_FOUND");
  const comparison = await customer.query(api.stylistOffers.forRequest, { requestId, paginationOpts: { cursor: null, numItems: 20 } });
  expect(comparison.page[0]?.stylist.name).toBe("Test stylist");
  expect(JSON.stringify(comparison)).not.toContain("13800138000");
  const bookingId = await customer.mutation(api.serviceBookings.accept, { requestId, offerId, expectedRequestVersion: 2, expectedOfferVersion: 1, contact: { phone: "13900139000" }, consent: true, idempotencyKey: "dev-booking-key-000001" });
  expect(await customer.query(api.bookingLifecycle.contacts, { bookingId })).toEqual({ phone: "13800138000", wechat: undefined });
  expect(await stylist.query(api.bookingLifecycle.contacts, { bookingId })).toEqual({ phone: "13900139000", wechat: undefined });
  expect(await other.query(api.bookingLifecycle.contacts, { bookingId })).toBeNull();
  expect((await t.run(ctx => ctx.db.get(bookingId)))?.status).toBe("confirmed");
});

test("development text mode refuses publishing a request with image references", async () => {
  const t = convexTest(schema, modules), customer = t.withIdentity({ subject: "test-customer" }), now = Date.now(), start = now + 86400_000;
  const draft = await customer.mutation(api.hairRequests.save, { title: "Fictional haircut request", description: "A fictional request for a practical haircut with a simple routine.", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], currentLength: "shoulder", unacceptableChanges: "no color", availability: [{ start, end: start + 3 * 3600_000 }], adjacentAllowed: false, expectedVersion: 0, idempotencyKey: "dev-image-draft-key-01" });
  const requestId = (await t.run(async ctx => ctx.db.normalizeId("hairRequests", draft.requestId)))!;
  await t.run(ctx => ctx.db.insert("requestMedia", { requestId, owner: "test-customer", purpose: "current", active: true, createdAt: now, updatedAt: now }));
  await expect(customer.mutation(api.hairRequests.publish, { requestId, expectedVersion: 1, audienceConsent: true, idempotencyKey: "dev-image-publish-key-1" })).rejects.toThrow("IMAGES_NOT_AVAILABLE");
});
