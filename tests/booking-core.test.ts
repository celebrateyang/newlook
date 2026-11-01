import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { makeFunctionReference } from "convex/server";
import schema from "../convex/schema";
import { acceptBooking, type AcceptArgs } from "../convex/bookingCore";
import type { Id } from "../convex/_generated/dataModel";
import { api, internal } from "../convex/_generated/api";

const modules = { "../convex/_generated/server.js": () => import("../convex/_generated/server"), "../convex/serviceBookings.ts": () => import("../convex/serviceBookings"), "../convex/stylistOffers.ts": () => import("../convex/stylistOffers"), "../convex/marketplaceCleanup.ts": () => import("../convex/marketplaceCleanup"), "../convex/hairRequests.ts": () => import("../convex/hairRequests") };
async function setup() {
  const t = convexTest(schema, modules), now = Date.now(), start = now + 24 * 3600_000;
  const ids = await t.run(async ctx => {
    const requestId = await ctx.db.insert("hairRequests", { owner: "customer", title: "Test haircut", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "Need a haircut with a simple routine", currentLength: "short", unacceptableChanges: "no dye", availability: [{ start: start - 3600_000, end: start + 4 * 3600_000 }], adjacentAllowed: false, status: "open", version: 1, expiresAt: now + 7 * 86400_000, createdAt: now, updatedAt: now });
    const profileId = await ctx.db.insert("stylistProfiles", { owner: "stylist", status: "approved", accepting: true, visible: true, version: 1, createdAt: now, updatedAt: now });
    const profileVersionId = await ctx.db.insert("stylistProfileVersions", { profileId, version: 1, name: "Stylist", salon: { name: "Salon", address: "Street", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, location: null }, services: ["cut"], specialties: ["cut"], introduction: "", portfolioIds: [], displayConsentAt: now, reviewStatus: "approved", submittedAt: now });
    await ctx.db.patch(profileId, { approvedVersionId: profileVersionId });
    const plan = { description: "A practical haircut and styling plan", feasibility: "possible", adjustments: "none", included: "cut", excluded: "color", start, durationMinutes: 60, price: { type: "fixed" as const, minFen: 10000, maxFen: 10000 } };
    const offerId = await ctx.db.insert("stylistOffers", { requestId, stylist: "stylist", requestVersion: 1, version: 1, profileVersionId, plan, status: "active", expiresAt: now + 12 * 3600_000, createdAt: now, updatedAt: now });
    await ctx.db.insert("offerContacts", { offerId, owner: "stylist", offerVersion: 1, phone: "13800138000", consentAt: now, createdAt: now });
    return { requestId, offerId, profileId, profileVersionId, plan };
  });
  const args: AcceptArgs = { requestId: ids.requestId, offerId: ids.offerId, expectedRequestVersion: 1, expectedOfferVersion: 1, idempotencyKey: "booking-accept-key-0001", contact: { phone: "13900139000" }, consent: true };
  return { t, ids, args, now, start };
}

test("acceptance saves the server plan, mutually consented contacts and single event atomically", async () => {
  const { t, ids, args } = await setup();
  const bookingId = await t.run(ctx => acceptBooking(ctx, "customer", args));
  expect(await t.run(ctx => acceptBooking(ctx, "customer", args))).toBe(bookingId);
  const snapshot = await t.run(async ctx => ({ booking: await ctx.db.get(bookingId), revisions: await ctx.db.query("bookingRevisions").collect(), contacts: await ctx.db.query("bookingContacts").collect(), events: await ctx.db.query("marketplaceEvents").collect(), notifications: await ctx.db.query("notifications").collect() }));
  expect(snapshot.booking).toMatchObject({ status: "confirmed", requestId: ids.requestId });
  expect(snapshot.revisions[0].plan.price.minFen).toBe(10000);
  expect(snapshot.revisions[0].stylistName).toBe("Stylist");
  expect(snapshot.contacts).toHaveLength(2);
  expect(snapshot.events).toHaveLength(1);
  expect(snapshot.notifications).toHaveLength(2);
  await expect(t.run(ctx => acceptBooking(ctx, "customer", { ...args, contact: { phone: "13700137000" } }))).rejects.toThrow("IDEMPOTENCY_CONFLICT");
});

test("wrong owner, missing consent, stale versions and suspended stylist are rejected", async () => {
  const { t, ids, args } = await setup();
  await expect(t.run(ctx => acceptBooking(ctx, "other", args))).rejects.toThrow("NOT_FOUND");
  await expect(t.run(ctx => acceptBooking(ctx, "customer", { ...args, consent: false }))).rejects.toThrow("CONTACT_CONSENT_REQUIRED");
  await expect(t.run(ctx => acceptBooking(ctx, "customer", { ...args, expectedOfferVersion: 2 }))).rejects.toThrow("VERSION_CONFLICT");
  await t.run(ctx => ctx.db.patch(ids.profileId, { status: "suspended" }));
  await expect(t.run(ctx => acceptBooking(ctx, "customer", args))).rejects.toThrow("STYLIST_UNAVAILABLE");
  expect(await t.run(ctx => ctx.db.query("serviceBookings").collect())).toHaveLength(0);
});

test("an existing booking in either role blocks overlapping appointments", async () => {
  const { t, ids, args, now, start } = await setup();
  await t.run(ctx => ctx.db.insert("serviceBookings", { requestId: ids.requestId, offerId: ids.offerId, customer: "someone-else", stylist: "customer", status: "confirmed", currentRevision: 1, start: start - 3600_000, end: start - 5 * 60_000, createdAt: now, updatedAt: now }));
  // Use another request ID for the existing booking so the unique-request guard is not the reason.
  await t.run(async ctx => { const row = (await ctx.db.query("serviceBookings").collect())[0]; const other = await ctx.db.insert("hairRequests", { owner: "x", title: "Other request", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "Another request for a haircut", currentLength: "short", unacceptableChanges: "none", availability: [], adjacentAllowed: false, status: "matched", version: 1, createdAt: now, updatedAt: now }); await ctx.db.patch(row._id, { requestId: other }); });
  await expect(t.run(ctx => acceptBooking(ctx, "customer", args))).rejects.toThrow("TIME_CONFLICT");
});

test("the externally callable acceptance remains closed even with otherwise valid data", async () => {
  const { t, args, ids } = await setup();
  const accept = makeFunctionReference<"mutation", AcceptArgs, string>("serviceBookings:accept");
  await expect(t.withIdentity({ subject: "customer" }).mutation(accept, args)).rejects.toThrow("MARKETPLACE_CLOSED");
  expect(await t.run(ctx => ctx.db.query("serviceBookings").collect())).toHaveLength(0);
  await expect(t.withIdentity({ subject: "stylist" }).mutation(api.stylistOffers.submit, { requestId: ids.requestId, expectedRequestVersion: 1, expectedOfferVersion: 1, plan: ids.plan, contact: { phone: "13800138000" }, consent: true, idempotencyKey: "offer-submission-key-0001" })).rejects.toThrow("MARKETPLACE_CLOSED");
});

test("competing selections for one request cannot create two bookings", async () => {
  const { t, ids, args, now } = await setup();
  const secondOfferId = await t.run(async ctx => {
    const profileId = await ctx.db.insert("stylistProfiles", { owner: "stylist-two", status: "approved", accepting: true, visible: true, version: 1, createdAt: now, updatedAt: now });
    const profileVersionId = await ctx.db.insert("stylistProfileVersions", { profileId, version: 1, name: "Second stylist", salon: { name: "Salon 2", address: "Street 2", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, location: null }, services: ["cut"], specialties: ["cut"], introduction: "", portfolioIds: [], displayConsentAt: now, reviewStatus: "approved", submittedAt: now });
    await ctx.db.patch(profileId, { approvedVersionId: profileVersionId });
    const offerId = await ctx.db.insert("stylistOffers", { requestId: ids.requestId, stylist: "stylist-two", requestVersion: 1, version: 1, profileVersionId, plan: ids.plan, status: "active", expiresAt: now + 12 * 3600_000, createdAt: now, updatedAt: now });
    await ctx.db.insert("offerContacts", { offerId, owner: "stylist-two", offerVersion: 1, phone: "13700137000", consentAt: now, createdAt: now });
    return offerId;
  });
  const outcomes = await Promise.allSettled([t.run(ctx => acceptBooking(ctx, "customer", args)), t.run(ctx => acceptBooking(ctx, "customer", { ...args, offerId: secondOfferId, idempotencyKey: "booking-second-key-0001" }))]);
  expect(outcomes.filter(value => value.status === "fulfilled")).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("serviceBookings").collect())).toHaveLength(1);
});

test("offer comparison is owner-only and never returns private contact fields", async () => {
  const { t, ids } = await setup();
  const list = makeFunctionReference<"query", { requestId: Id<"hairRequests">; paginationOpts: { cursor: null; numItems: number } }, { page: unknown[] }>("stylistOffers:forRequest");
  const params = { requestId: ids.requestId, paginationOpts: { cursor: null, numItems: 10 } };
  const result = await t.withIdentity({ subject: "customer" }).query(list, params);
  expect(result.page).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain("13800138000");
  await expect(t.withIdentity({ subject: "other" }).query(list, params)).rejects.toThrow("NOT_FOUND");
  const withdraw = makeFunctionReference<"mutation", { offerId: Id<"stylistOffers">; expectedVersion: number; idempotencyKey: string }, number>("stylistOffers:withdraw");
  const args = { offerId: ids.offerId, expectedVersion: 1, idempotencyKey: "offer-withdraw-key-0001" };
  await expect(t.withIdentity({ subject: "other" }).mutation(withdraw, args)).rejects.toThrow("NOT_FOUND");
  expect(await t.withIdentity({ subject: "stylist" }).mutation(withdraw, args)).toBe(2);
  expect(await t.withIdentity({ subject: "stylist" }).mutation(withdraw, args)).toBe(2);
  expect(await t.run(ctx => ctx.db.query("offerContacts").collect())).toHaveLength(0);
});

test("concurrent customers cannot book the same stylist for overlapping times", async () => {
  const { t, ids, args, now, start } = await setup();
  const second = await t.run(async ctx => {
    const requestId = await ctx.db.insert("hairRequests", { owner: "customer-two", title: "Another haircut", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "Another practical hairstyle request", currentLength: "short", unacceptableChanges: "none", availability: [{ start: start - 3600_000, end: start + 4 * 3600_000 }], adjacentAllowed: false, status: "open", version: 1, expiresAt: now + 7 * 86400_000, createdAt: now, updatedAt: now });
    const offerId = await ctx.db.insert("stylistOffers", { requestId, stylist: "stylist", requestVersion: 1, version: 1, profileVersionId: ids.profileVersionId, plan: ids.plan, status: "active", expiresAt: now + 12 * 3600_000, createdAt: now, updatedAt: now });
    await ctx.db.insert("offerContacts", { offerId, owner: "stylist", offerVersion: 1, phone: "13800138000", consentAt: now, createdAt: now });
    return { requestId, offerId };
  });
  const outcomes = await Promise.allSettled([t.run(ctx => acceptBooking(ctx, "customer", args)), t.run(ctx => acceptBooking(ctx, "customer-two", { ...args, ...second, idempotencyKey: "booking-overlap-key-0001" }))]);
  expect(outcomes.filter(value => value.status === "fulfilled")).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("serviceBookings").collect())).toHaveLength(1);
});

test("expired offers remove private contacts and produce one owner notification", async () => {
  const { t, ids, now } = await setup();
  await t.run(ctx => ctx.db.patch(ids.offerId, { expiresAt: now - 1 }));
  await t.mutation(internal.marketplaceCleanup.expire, {});
  await t.mutation(internal.marketplaceCleanup.expire, {});
  expect((await t.run(ctx => ctx.db.get(ids.offerId)))?.status).toBe("expired");
  expect(await t.run(ctx => ctx.db.query("offerContacts").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("notifications").collect())).toMatchObject([{ recipient: "customer", category: "offer_expired" }]);
});

test("expired requests revoke grants, invalidate offers and notify once without completing bookings", async () => {
  const { t, ids, now } = await setup();
  const grantId = await t.run(async ctx => {
    await ctx.db.patch(ids.requestId, { expiresAt: now - 1 });
    const mediaId = await ctx.db.insert("requestMedia", { requestId: ids.requestId, owner: "customer", purpose: "current", active: true, createdAt: now, updatedAt: now });
    return ctx.db.insert("requestPhotoGrants", { requestId: ids.requestId, mediaId, owner: "customer", stylist: "stylist", status: "granted", expiresAt: now + 10000, createdAt: now, updatedAt: now });
  });
  await t.mutation(internal.marketplaceCleanup.expire, {});
  await t.mutation(internal.marketplaceCleanup.expire, {});
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).toMatchObject({ status: "expired", version: 2 });
  expect((await t.run(ctx => ctx.db.get(ids.offerId)))?.status).toBe("expired");
  expect((await t.run(ctx => ctx.db.get(grantId)))?.status).toBe("revoked");
  expect(await t.run(ctx => ctx.db.query("offerContacts").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("notifications").collect())).toMatchObject([{ recipient: "customer", category: "request_expired" }]);
  expect(await t.run(ctx => ctx.db.query("serviceBookings").collect())).toHaveLength(0);
});

test("closing a request invalidates offers and deletes their private contacts", async () => {
  const { t, ids } = await setup();
  await t.withIdentity({ subject: "customer" }).mutation(api.hairRequests.close, { requestId: ids.requestId, expectedVersion: 1, idempotencyKey: "close-request-key-0001" });
  expect((await t.run(ctx => ctx.db.get(ids.offerId)))?.status).toBe("invalidated");
  expect(await t.run(ctx => ctx.db.query("offerContacts").collect())).toHaveLength(0);
});
