import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createHmac } from "node:crypto";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { hasLiveRequestDependency, removeRequestMedia } from "../convex/marketplaceMediaHelpers";

const modules = { "../convex/_generated/server.js": () => import("../convex/_generated/server"), "../convex/bookingLifecycle.ts": () => import("../convex/bookingLifecycle"), "../convex/marketplaceSafety.ts": () => import("../convex/marketplaceSafety"), "../convex/marketplaceCleanup.ts": () => import("../convex/marketplaceCleanup"), "../convex/privacy.ts": () => import("../convex/privacy"), "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup") };
const hour = 3600_000;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-30T00:00:00Z")); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
async function setup() {
  const t = convexTest(schema, modules), now = Date.now(), start = now + 4 * hour;
  const ids = await t.run(async ctx => {
    const requestId = await ctx.db.insert("hairRequests", { owner: "customer", title: "Test request", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut"], description: "This is a realistic haircut request", currentLength: "short", unacceptableChanges: "none", availability: [{ start, end: start + hour }], adjacentAllowed: false, status: "matched", version: 1, createdAt: now, updatedAt: now });
    const profileId = await ctx.db.insert("stylistProfiles", { owner: "stylist", status: "approved", accepting: true, visible: true, version: 1, createdAt: now, updatedAt: now });
    const salon = { name: "Salon", address: "Street", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, location: null };
    const pv = await ctx.db.insert("stylistProfileVersions", { profileId, version: 1, name: "Stylist", salon, services: ["cut"], specialties: ["cut"], introduction: "", portfolioIds: [], displayConsentAt: now, reviewStatus: "approved", submittedAt: now });
    const plan = { description: "A practical haircut and styling plan", feasibility: "possible", adjustments: "none", included: "cut", excluded: "color", start, durationMinutes: 60, price: { type: "fixed" as const, minFen: 10000, maxFen: 10000 } };
    const offerId = await ctx.db.insert("stylistOffers", { requestId, stylist: "stylist", requestVersion: 1, version: 1, profileVersionId: pv, plan, status: "accepted", expiresAt: now + hour, createdAt: now, updatedAt: now });
    const bookingId = await ctx.db.insert("serviceBookings", { requestId, offerId, customer: "customer", stylist: "stylist", status: "confirmed", currentRevision: 1, start, end: start + hour, createdAt: now, updatedAt: now });
    await ctx.db.insert("bookingRevisions", { bookingId, version: 1, plan, salon, stylistName: "Stylist", status: "accepted", createdAt: now, updatedAt: now });
    for (const owner of ["customer", "stylist"]) await ctx.db.insert("bookingContacts", { bookingId, owner, phone: "13800138000", consentVersion: 1, expiresAt: start + 31 * 86400_000, createdAt: now, updatedAt: now });
    return { requestId, offerId, bookingId, plan, salon };
  });
  return { t, ids, now, start, customer: t.withIdentity({ subject: "customer" }), stylist: t.withIdentity({ subject: "stylist" }), other: t.withIdentity({ subject: "other" }) };
}

test("completion needs two distinct participants on current version and never completes on timeout", async () => {
  const { t, ids, customer, stylist, other } = await setup(), base = { bookingId: ids.bookingId, expectedRevision: 1, idempotencyKey: "completion-key-00001" };
  await expect(other.mutation(api.bookingLifecycle.complete, base)).rejects.toThrow("NOT_FOUND");
  await expect(customer.mutation(api.bookingLifecycle.complete, base)).rejects.toThrow("TOO_EARLY");
  vi.advanceTimersByTime(4 * hour);
  expect(await customer.mutation(api.bookingLifecycle.complete, base)).toBe("pending");
  expect(await customer.mutation(api.bookingLifecycle.complete, base)).toBe("pending");
  await expect(customer.mutation(api.bookingLifecycle.complete, { ...base, idempotencyKey: "completion-key-00002" })).rejects.toThrow("ALREADY_CONFIRMED");
  vi.advanceTimersByTime(31 * 86400_000);
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.status).toBe("completion_pending");
  expect(await stylist.mutation(api.bookingLifecycle.complete, { ...base, idempotencyKey: "completion-key-00003" })).toBe("completed");
  expect(await t.run(ctx => ctx.db.query("bookingContacts").collect())).toHaveLength(0);
});

test("pending completion is reminded once and archived without becoming completed", async () => {
  const { t, ids, customer } = await setup();
  vi.advanceTimersByTime(4 * hour);
  await customer.mutation(api.bookingLifecycle.complete, { bookingId: ids.bookingId, expectedRevision: 1, idempotencyKey: "completion-reminder-key-01" });
  vi.advanceTimersByTime(7 * 86400_000 + 1);
  await t.mutation(internal.bookingLifecycle.expire, {});
  await t.mutation(internal.bookingLifecycle.expire, {});
  const reminders = (await t.run(ctx => ctx.db.query("notifications").collect())).filter(item => item.category === "completion_reminder");
  expect(reminders).toHaveLength(1);
  expect(reminders[0].recipient).toBe("stylist");
  vi.advanceTimersByTime(23 * 86400_000);
  await t.mutation(internal.bookingLifecycle.expire, {});
  const booking = await t.run(ctx => ctx.db.get(ids.bookingId));
  expect(booking?.completionArchivedAt).toBeDefined();
  expect(booking?.status).toBe("completion_pending");
  expect(booking?.nextCompletionActionAt).toBeUndefined();
});

async function runTerminalCleanup(t: Awaited<ReturnType<typeof setup>>["t"], requestId: Awaited<ReturnType<typeof setup>>["ids"]["requestId"]) {
  await t.mutation(internal.marketplaceCleanup.purgeBookings, { status: "cancelled" });
  await t.mutation(internal.marketplaceCleanup.purgeRequests, { status: "matched" });
  await t.mutation(internal.marketplaceCleanup.purgeRequestOffers, { requestId });
}

test("terminal records expire after 90 days unless an unresolved report requires them", async () => {
  const { t, ids, customer } = await setup();
  await customer.mutation(api.bookingLifecycle.cancel, { bookingId: ids.bookingId, expectedRevision: 1, category: "schedule", idempotencyKey: "retention-cancel-key-01" });
  await customer.mutation(api.marketplaceSafety.reportBooking, { bookingId: ids.bookingId, category: "service_dispute", details: "pending review", idempotencyKey: "retention-report-key-01" });
  vi.advanceTimersByTime(91 * 86400_000);
  await runTerminalCleanup(t, ids.requestId);
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).not.toBeNull();
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).not.toBeNull();
  const report = (await t.run(ctx => ctx.db.query("marketplaceReports").collect()))[0];
  await t.run(ctx => ctx.db.patch(report._id, { status: "resolved", resolution: "reviewed", updatedAt: Date.now() }));
  await runTerminalCleanup(t, ids.requestId);
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toBeNull();
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).toBeNull();
  expect(await t.run(ctx => ctx.db.query("bookingRevisions").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("offerContacts").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.get(report._id))).not.toBeNull();
});

test("terminal cleanup batches revision history before deleting the booking", async () => {
  const { t, ids, customer, now } = await setup();
  await customer.mutation(api.bookingLifecycle.cancel, { bookingId: ids.bookingId, expectedRevision: 1, category: "schedule", idempotencyKey: "retention-batch-key-001" });
  await t.run(async ctx => {
    for (let version = 2; version <= 102; version++) await ctx.db.insert("bookingRevisions", { bookingId: ids.bookingId, version, plan: ids.plan, salon: ids.salon, status: "rejected", createdAt: now, updatedAt: now });
  });
  vi.advanceTimersByTime(91 * 86400_000);
  await runTerminalCleanup(t, ids.requestId);
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).not.toBeNull();
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).not.toBeNull();
  await runTerminalCleanup(t, ids.requestId);
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toBeNull();
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).toBeNull();
});

test("pending reports do not starve later expired bookings and requests", async () => {
  const { t, ids, now } = await setup();
  const targets = await t.run(async ctx => {
    const originalRequest = (await ctx.db.get(ids.requestId))!;
    const originalBooking = (await ctx.db.get(ids.bookingId))!;
    const { _id: _requestId, _creationTime: _requestCreated, ...request } = originalRequest;
    const { _id: _bookingId, _creationTime: _bookingCreated, ...booking } = originalBooking;
    void [_requestId, _requestCreated, _bookingId, _bookingCreated];
    for (let i = 0; i < 101; i++) {
      const requestId = await ctx.db.insert("hairRequests", { ...request, status: "closed" });
      const bookingId = await ctx.db.insert("serviceBookings", { ...booking, requestId, status: "cancelled" });
      for (const [targetType, targetId] of [["request", requestId], ["booking", bookingId]] as const) await ctx.db.insert("marketplaceReports", { targetType, targetId, reason: "test", details: "pending", status: "pending", createdAt: now, updatedAt: now });
    }
    const requestId = await ctx.db.insert("hairRequests", { ...request, status: "closed" });
    const bookingId = await ctx.db.insert("serviceBookings", { ...booking, requestId, status: "cancelled" });
    return { requestId, bookingId };
  });
  vi.advanceTimersByTime(91 * 86400_000);
  for (let i = 0; i < 3; i++) {
    await t.mutation(internal.marketplaceCleanup.purgeBookings, { status: "cancelled" });
    await t.mutation(internal.marketplaceCleanup.purgeRequests, { status: "closed" });
    await t.mutation(internal.marketplaceCleanup.purgeRequestOffers, { requestId: targets.requestId });
    vi.advanceTimersByTime(hour);
  }
  expect(await t.run(ctx => ctx.db.get(targets.bookingId))).toBeNull();
  expect(await t.run(ctx => ctx.db.get(targets.requestId))).toBeNull();
  expect(await t.run(ctx => ctx.db.query("marketplaceReports").collect())).toHaveLength(202);
  expect(await t.run(ctx => ctx.db.query("serviceBookings").withIndex("by_status_updated", q => q.eq("status", "cancelled")).collect())).toHaveLength(101);
});

test("pending offer reports do not prevent later offers from being purged", async () => {
  const { t, ids, now } = await setup();
  const lastOffer = await t.run(async ctx => {
    await ctx.db.delete(ids.bookingId);
    await ctx.db.patch(ids.requestId, { status: "closed" });
    const original = (await ctx.db.get(ids.offerId))!;
    const { _id, _creationTime, ...offer } = original;
    void [_id, _creationTime];
    for (let i = 0; i < 101; i++) {
      const targetId = await ctx.db.insert("stylistOffers", offer);
      await ctx.db.insert("marketplaceReports", { targetType: "offer", targetId, reason: "test", details: "pending", status: "pending", createdAt: now, updatedAt: now });
    }
    return await ctx.db.insert("stylistOffers", offer);
  });
  vi.advanceTimersByTime(91 * 86400_000);
  await t.mutation(internal.marketplaceCleanup.purgeRequestOffers, { requestId: ids.requestId });
  await t.mutation(internal.marketplaceCleanup.purgeRequestOffers, { requestId: ids.requestId });
  expect(await t.run(ctx => ctx.db.get(lastOffer))).toBeNull();
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).not.toBeNull();
  expect(await t.run(ctx => ctx.db.query("stylistOffers").collect())).toHaveLength(101);
});

test("hourly cleanup dispatches the independent scans", async () => {
  const { t, ids, customer } = await setup();
  await customer.mutation(api.bookingLifecycle.cancel, { bookingId: ids.bookingId, expectedRevision: 1, category: "schedule", idempotencyKey: "scheduled-retention-001" });
  vi.advanceTimersByTime(91 * 86400_000);
  for (let i = 0; i < 2; i++) {
    await t.mutation(internal.marketplaceCleanup.expire, {});
    await t.finishAllScheduledFunctions(() => vi.runAllTimers());
  }
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toBeNull();
  expect(await t.run(ctx => ctx.db.get(ids.requestId))).toBeNull();
});

test("cancellation requires participant and current version, clears contacts and grants", async () => {
  const { t, ids, customer, other, now } = await setup();
  const media = await t.run(async ctx => { const mediaId = await ctx.db.insert("requestMedia", { requestId: ids.requestId, owner: "customer", purpose: "current", active: true, createdAt: now, updatedAt: now }); const grantId = await ctx.db.insert("requestPhotoGrants", { requestId: ids.requestId, mediaId, owner: "customer", stylist: "stylist", status: "granted", expiresAt: now + day, createdAt: now, updatedAt: now }); return grantId; });
  const args = { bookingId: ids.bookingId, expectedRevision: 1, category: "schedule" as const, idempotencyKey: "cancel-booking-key-0001" };
  await expect(other.mutation(api.bookingLifecycle.cancel, args)).rejects.toThrow("NOT_FOUND");
  expect(await customer.mutation(api.bookingLifecycle.cancel, args)).toBe(true);
  expect(await customer.mutation(api.bookingLifecycle.cancel, args)).toBe(true);
  expect((await t.run(ctx => ctx.db.get(media)))?.status).toBe("revoked");
  expect(await t.run(ctx => ctx.db.query("bookingContacts").collect())).toHaveLength(0);
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.status).toBe("cancelled");
});

test("contact updates require renewed consent and cannot restore blocked contact access", async () => {
  const { t, ids, customer, stylist, other } = await setup();
  const args = { bookingId: ids.bookingId, expectedRevision: 1, contact: { phone: "13900139000" }, consent: true, idempotencyKey: "contact-update-key-001" };
  await expect(other.mutation(api.bookingLifecycle.updateContact, args)).rejects.toThrow("NOT_FOUND");
  await expect(customer.mutation(api.bookingLifecycle.updateContact, { ...args, consent: false })).rejects.toThrow("CONTACT_CONSENT_REQUIRED");
  expect(await customer.mutation(api.bookingLifecycle.updateContact, args)).toBe(true);
  expect(await customer.mutation(api.bookingLifecycle.updateContact, args)).toBe(true);
  expect(await stylist.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toMatchObject({ phone: "13900139000" });
  expect((await t.run(ctx => ctx.db.query("notifications").collect())).filter(row => row.category === "booking_contact_changed")).toHaveLength(1);
  await stylist.mutation(api.marketplaceSafety.blockFromBooking, { bookingId: ids.bookingId });
  await expect(customer.mutation(api.bookingLifecycle.updateContact, { ...args, idempotencyKey: "contact-update-key-002" })).rejects.toThrow("NOT_FOUND");
  expect(await stylist.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toBeNull();
});

test("cancellation notes are versioned, avoid contacts and are redacted with their author", async () => {
  const { t, ids, customer, stylist } = await setup();
  const base = { bookingId: ids.bookingId, expectedRevision: 1, category: "schedule" as const, idempotencyKey: "cancel-with-note-key-01" };
  await expect(customer.mutation(api.bookingLifecycle.cancel, { ...base, note: "call 13800138000" })).rejects.toThrow("INVALID_NOTE");
  await customer.mutation(api.bookingLifecycle.cancel, { ...base, note: "Schedule changed" });
  expect((await stylist.query(api.bookingLifecycle.detail, { bookingId: ids.bookingId }))?.booking.cancellationNote).toBe("Schedule changed");
  await expect(customer.mutation(api.bookingLifecycle.cancel, { ...base, note: "Different reason" })).rejects.toThrow("IDEMPOTENCY_CONFLICT");
  await customer.mutation(api.privacy.erase, { scope: "account" });
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.cancellationNote).toBeUndefined();
});
const day = 24 * hour;

test("proposal does not alter original appointment until the other party accepts", async () => {
  const { t, ids, customer, stylist, start } = await setup();
  const revised = { ...ids.plan, start: start + 2 * hour };
  const revisionId = await customer.mutation(api.bookingLifecycle.proposeChange, { bookingId: ids.bookingId, expectedRevision: 1, plan: revised, idempotencyKey: "change-propose-key-001" });
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.start).toBe(start);
  const normalized = (await t.run(async ctx => ctx.db.normalizeId("bookingRevisions", revisionId)))!;
  const args = { bookingId: ids.bookingId, revisionId: normalized, expectedRevision: 1, decision: "accept" as const, idempotencyKey: "change-decide-key-0001" };
  await expect(customer.mutation(api.bookingLifecycle.decideChange, args)).rejects.toThrow("NOT_FOUND");
  expect(await stylist.mutation(api.bookingLifecycle.decideChange, args)).toBe("accept");
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toMatchObject({ start: revised.start, currentRevision: 2, status: "confirmed" });
  await expect(customer.mutation(api.bookingLifecycle.complete, { bookingId: ids.bookingId, expectedRevision: 1, idempotencyKey: "completion-stale-0001" })).rejects.toThrow("VERSION_CONFLICT");
});

test("expired change keeps the original appointment and never completes the order", async () => {
  const { t, ids, customer, start } = await setup();
  await customer.mutation(api.bookingLifecycle.proposeChange, { bookingId: ids.bookingId, expectedRevision: 1, plan: { ...ids.plan, start: start + 2 * hour }, idempotencyKey: "change-expiry-key-0001" });
  vi.advanceTimersByTime(4 * hour + 1);
  await t.mutation(internal.bookingLifecycle.expire, {});
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toMatchObject({ start, status: "confirmed", currentRevision: 1 });
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.pendingRevisionId).toBeUndefined();
});

test("a changed plan clears the old completion declaration", async () => {
  const { t, ids, customer, stylist } = await setup();
  vi.advanceTimersByTime(4 * hour);
  await customer.mutation(api.bookingLifecycle.complete, { bookingId: ids.bookingId, expectedRevision: 1, idempotencyKey: "completion-old-key-0001" });
  const revisionId = await stylist.mutation(api.bookingLifecycle.proposeChange, { bookingId: ids.bookingId, expectedRevision: 1, plan: { ...ids.plan, price: { type: "fixed", minFen: 12000, maxFen: 12000 } }, idempotencyKey: "change-after-start-0001" });
  const normalized = (await t.run(async ctx => ctx.db.normalizeId("bookingRevisions", revisionId)))!;
  await customer.mutation(api.bookingLifecycle.decideChange, { bookingId: ids.bookingId, revisionId: normalized, expectedRevision: 1, decision: "accept", idempotencyKey: "change-accept-new-0001" });
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toMatchObject({ status: "confirmed", currentRevision: 2 });
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.completionBy).toBeUndefined();
});

test("blocking removes contacts without cancelling the booking; reports require a participant", async () => {
  const { t, ids, customer, stylist, other } = await setup();
  expect(await customer.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toMatchObject({ phone: "13800138000" });
  await expect(other.mutation(api.marketplaceSafety.blockFromBooking, { bookingId: ids.bookingId })).rejects.toThrow("NOT_FOUND");
  await customer.mutation(api.marketplaceSafety.blockFromBooking, { bookingId: ids.bookingId });
  expect(await stylist.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toBeNull();
  await customer.mutation(api.marketplaceSafety.unblockFromBooking, { bookingId: ids.bookingId });
  expect(await stylist.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toBeNull();
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.status).toBe("confirmed");
  await expect(other.mutation(api.marketplaceSafety.reportBooking, { bookingId: ids.bookingId, category: "harassment", details: "", idempotencyKey: "report-other-key-00001" })).rejects.toThrow("NOT_FOUND");
  const report = { bookingId: ids.bookingId, category: "service_dispute" as const, details: "", idempotencyKey: "report-owner-key-00001" };
  const reportId = await customer.mutation(api.marketplaceSafety.reportBooking, report);
  expect(reportId).toBe(await customer.mutation(api.marketplaceSafety.reportBooking, report));
  expect(await t.run(ctx => ctx.db.query("marketplaceReports").collect())).toHaveLength(1);
  const normalized = (await t.run(async ctx => ctx.db.normalizeId("marketplaceReports", reportId)))!;
  const resolution = { reportId: normalized, resolution: "Reviewed", idempotencyKey: "report-review-key-0001" };
  await expect(other.mutation(api.marketplaceSafety.resolveReport, resolution)).rejects.toThrow("FORBIDDEN");
  vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "admin");
  const admin = t.withIdentity({ subject: "admin" });
  expect(await admin.mutation(api.marketplaceSafety.resolveReport, resolution)).toBe(true);
  expect(await admin.mutation(api.marketplaceSafety.resolveReport, resolution)).toBe(true);
});

test("deleted counterpart cannot be recovered through contact or booking snapshot", async () => {
  const { t, ids, customer } = await setup();
  await t.run(ctx => ctx.db.insert("deletedAccounts", { clerkId: "stylist", createdAt: Date.now() }));
  expect(await customer.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toBeNull();
  const result = await customer.query(api.bookingLifecycle.detail, { bookingId: ids.bookingId });
  expect(result?.revisions).toEqual([]);
  expect(JSON.stringify(result)).not.toContain("Salon");
});

test("accepting a reschedule rechecks conflicts and leaves the old time occupied", async () => {
  const { t, ids, customer, stylist, now, start } = await setup();
  const newStart = start + 2 * hour;
  const revisionId = await customer.mutation(api.bookingLifecycle.proposeChange, { bookingId: ids.bookingId, expectedRevision: 1, plan: { ...ids.plan, start: newStart }, idempotencyKey: "change-conflict-key-001" });
  const normalized = (await t.run(async ctx => ctx.db.normalizeId("bookingRevisions", revisionId)))!;
  await t.run(ctx => ctx.db.insert("serviceBookings", { requestId: ids.requestId, offerId: ids.offerId, customer: "other", stylist: "stylist", status: "confirmed", currentRevision: 1, start: newStart, end: newStart + hour, createdAt: now, updatedAt: now }));
  await expect(stylist.mutation(api.bookingLifecycle.decideChange, { bookingId: ids.bookingId, revisionId: normalized, expectedRevision: 1, decision: "accept", idempotencyKey: "change-conflict-accept-01" })).rejects.toThrow("TIME_CONFLICT");
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toMatchObject({ start, status: "confirmed", currentRevision: 1 });
});

test("account deletion cancels active booking, clears contacts and redacts the deleted stylist", async () => {
  const { t, ids, stylist, customer } = await setup();
  await stylist.mutation(api.privacy.erase, { scope: "account" });
  const booking = await t.run(ctx => ctx.db.get(ids.bookingId));
  expect(booking).toMatchObject({ status: "cancelled", cancellationCategory: "account_deleted", customer: "customer" });
  expect(booking?.stylist).toBeUndefined();
  expect(await t.run(ctx => ctx.db.query("bookingContacts").collect())).toHaveLength(0);
  const detail = await customer.query(api.bookingLifecycle.detail, { bookingId: ids.bookingId });
  expect(JSON.stringify(detail)).not.toContain("Salon");
  expect(JSON.stringify(detail)).not.toContain("Stylist");
  expect(JSON.stringify(detail)).not.toContain("A practical haircut and styling plan");
  expect((await t.run(ctx => ctx.db.query("notifications").collect())).filter(item => item.recipient === "customer")).toHaveLength(1);
});

test("verified Clerk deletion uses the same cancellation and redaction transaction", async () => {
  const { t, ids } = await setup();
  await t.run(async ctx => {
    await ctx.db.patch(ids.bookingId, { stylist: "user_stylist" });
    const contacts = await ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", ids.bookingId)).collect();
    for (const contact of contacts) if (contact.owner === "stylist") await ctx.db.patch(contact._id, { owner: "user_stylist" });
  });
  const secret = "test-only-secret-at-least-thirty-two-characters", issuedAt = Date.now();
  vi.stubEnv("SHARING_SIGNING_SECRET", secret);
  const signature = createHmac("sha256", secret).update(`newself-account-deletion-v1|user_stylist|${issuedAt}`).digest("hex");
  await t.mutation(api.privacy.eraseFromWebhook, { clerkId: "user_stylist", issuedAt, signature });
  expect(await t.run(ctx => ctx.db.get(ids.bookingId))).toMatchObject({ status: "cancelled", customer: "customer" });
  expect(await t.run(ctx => ctx.db.query("bookingContacts").collect())).toHaveLength(0);
});

test("request image dependency ends with the booking and explicit withdrawal notifies the stylist", async () => {
  const { t, ids, now } = await setup();
  const mediaId = await t.run(async ctx => {
    await ctx.db.patch(ids.requestId, { bookingId: ids.bookingId });
    return ctx.db.insert("requestMedia", { requestId: ids.requestId, owner: "customer", purpose: "target", active: true, createdAt: now, updatedAt: now });
  });
  expect(await t.run(ctx => hasLiveRequestDependency(ctx, { requestId: ids.requestId, active: true }))).toBe(true);
  await t.run(ctx => removeRequestMedia(ctx, mediaId));
  const notifications = await t.run(ctx => ctx.db.query("notifications").collect());
  expect(notifications).toMatchObject([{ recipient: "stylist", category: "request_image_withdrawn" }]);
  expect(JSON.stringify(notifications)).not.toContain("r2Key");
  await t.run(ctx => ctx.db.patch(ids.bookingId, { status: "cancelled" }));
  expect(await t.run(ctx => hasLiveRequestDependency(ctx, { requestId: ids.requestId, active: true }))).toBe(false);
});

test("deleting the customer removes their text but preserves the other participant's completion fact", async () => {
  const { t, ids, customer, stylist } = await setup();
  vi.advanceTimersByTime(4 * hour);
  await stylist.mutation(api.bookingLifecycle.complete, { bookingId: ids.bookingId, expectedRevision: 1, idempotencyKey: "stylist-completion-key-1" });
  await customer.mutation(api.privacy.erase, { scope: "account" });
  const booking = await t.run(ctx => ctx.db.get(ids.bookingId)), request = await t.run(ctx => ctx.db.get(ids.requestId));
  expect(booking).toMatchObject({ status: "cancelled", stylist: "stylist", completionBy: "stylist" });
  expect(booking?.customer).toBeUndefined();
  expect(request).toMatchObject({ title: "", description: "", currentLength: "" });
  const revisions = await t.run(ctx => ctx.db.query("bookingRevisions").collect());
  expect(revisions[0].plan.description).toBe(ids.plan.description);
});

test("contact expiry removes exchange copies without auto-completing a silent booking", async () => {
  const { t, ids, customer } = await setup();
  vi.advanceTimersByTime(32 * day);
  expect(await customer.query(api.bookingLifecycle.contacts, { bookingId: ids.bookingId })).toBeNull();
  await t.mutation(internal.bookingLifecycle.expire, {});
  expect(await t.run(ctx => ctx.db.query("bookingContacts").collect())).toHaveLength(0);
  expect((await t.run(ctx => ctx.db.get(ids.bookingId)))?.status).toBe("confirmed");
});
