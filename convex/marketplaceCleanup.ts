import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { removeRequestMedia } from "./marketplaceMediaHelpers";
import type { MutationCtx } from "./_generated/server";

async function cursorFor(ctx: MutationCtx, key: string) {
  return await ctx.db.query("marketplaceCleanupCursors").withIndex("by_key", q => q.eq("key", key)).unique();
}

async function saveCursor(ctx: MutationCtx, key: string, cursor: string | undefined) {
  const row = await cursorFor(ctx, key);
  if (row) await ctx.db.patch(row._id, { cursor });
  else await ctx.db.insert("marketplaceCleanupCursors", { key, cursor });
}

// This job removes expired private copies; it never changes service completion.
export const expire = internalMutation({ args: {}, handler: async ctx => {
  const now = Date.now(), retention = 90 * 86400_000;
  const requests = await ctx.db.query("hairRequests").withIndex("by_status_expiry", q => q.eq("status", "open").gt("expiresAt", 0).lte("expiresAt", now)).take(100);
  for (const request of requests) {
    // Optional legacy expiry values are not proof that a request has expired.
    if (!request.expiresAt || request.expiresAt > now) continue;
    await ctx.db.patch(request._id, { status: "expired", version: request.version + 1, updatedAt: now });
    for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", request._id)).collect()) if (grant.status !== "revoked") await ctx.db.patch(grant._id, { status: "revoked", updatedAt: now });
    for (const offer of await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", request._id).eq("status", "active")).collect()) {
      await ctx.db.patch(offer._id, { status: "expired", updatedAt: now });
      const contact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
      if (contact) await ctx.db.delete(contact._id);
    }
    if (request.owner) {
      const eventId = await ctx.db.insert("marketplaceEvents", { subjectType: "request", subjectId: request._id, type: "request_expired", version: request.version + 1, createdAt: now, expiresAt: now + retention });
      await ctx.db.insert("notifications", { recipient: request.owner, eventId, category: "request_expired", subjectType: "request", subjectId: request._id, createdAt: now, expiresAt: now + retention });
    }
  }
  const offers = await ctx.db.query("stylistOffers").withIndex("by_status_expiry", q => q.eq("status", "active").lte("expiresAt", now)).take(100);
  for (const offer of offers) {
    await ctx.db.patch(offer._id, { status: "expired", updatedAt: now });
    const contact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
    if (contact) await ctx.db.delete(contact._id);
    const request = await ctx.db.get(offer.requestId);
    if (request?.owner && request.status === "open") {
      const eventId = await ctx.db.insert("marketplaceEvents", { subjectType: "offer", subjectId: offer._id, type: "offer_expired", version: offer.version, createdAt: now, expiresAt: now + retention });
      await ctx.db.insert("notifications", { recipient: request.owner, eventId, category: "offer_expired", subjectType: "request", subjectId: request._id, createdAt: now, expiresAt: now + retention });
    }
  }
  for (const operation of await ctx.db.query("marketplaceOperations").withIndex("by_expiry", q => q.lte("expiresAt", now)).take(100)) await ctx.db.delete(operation._id);
  for (const quota of await ctx.db.query("marketplaceOfferQuotas").withIndex("by_day", q => q.lte("dayStart", now - retention)).take(100)) await ctx.db.delete(quota._id);
  for (const notification of await ctx.db.query("notifications").withIndex("by_expiry", q => q.lte("expiresAt", now)).take(100)) await ctx.db.delete(notification._id);
  for (const event of await ctx.db.query("marketplaceEvents").withIndex("by_expiry", q => q.lte("expiresAt", now)).take(100)) await ctx.db.delete(event._id);

  // Each independently paginated scan is a separate transaction: Convex permits
  // only one paginate() call per function execution.
  for (const status of ["completed", "cancelled"] as const) await ctx.scheduler.runAfter(0, internal.marketplaceCleanup.purgeBookings, { status });
  for (const status of ["draft", "closed", "expired", "matched", "hidden"] as const) await ctx.scheduler.runAfter(0, internal.marketplaceCleanup.purgeRequests, { status });
  for (const report of await ctx.db.query("marketplaceReports").withIndex("by_status_updated", q => q.eq("status", "resolved").lte("updatedAt", now - retention)).take(100)) await ctx.db.delete(report._id);
} });

export const purgeBookings = internalMutation({ args: { status: v.union(v.literal("completed"), v.literal("cancelled")) }, handler: async (ctx, { status }) => {
  const cutoff = Date.now() - 90 * 86400_000;
  const key = `booking:${status}`, cursor = await cursorFor(ctx, key);
  const page = await ctx.db.query("serviceBookings").withIndex("by_status_updated", q => q.eq("status", status).lte("updatedAt", cutoff)).paginate({ cursor: cursor?.cursor ?? null, numItems: 100 });
  for (const booking of page.page) {
    const reports = await ctx.db.query("marketplaceReports").withIndex("by_target", q => q.eq("targetType", "booking").eq("targetId", booking._id)).collect();
    if (reports.some(report => report.status === "pending")) continue;
    for (const row of await ctx.db.query("bookingRevisions").withIndex("by_booking_version", q => q.eq("bookingId", booking._id)).take(100)) await ctx.db.delete(row._id);
    for (const row of await ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", booking._id)).collect()) await ctx.db.delete(row._id);
    if (await ctx.db.query("bookingRevisions").withIndex("by_booking_version", q => q.eq("bookingId", booking._id)).first()) continue;
    const request = await ctx.db.get(booking.requestId);
    if (request?.bookingId === booking._id) await ctx.db.patch(request._id, { bookingId: undefined });
    await ctx.db.delete(booking._id);
  }
  await saveCursor(ctx, key, page.isDone ? undefined : page.continueCursor);
} });

export const purgeRequests = internalMutation({ args: { status: v.union(v.literal("draft"), v.literal("closed"), v.literal("expired"), v.literal("matched"), v.literal("hidden")) }, handler: async (ctx, { status }) => {
  const cutoff = Date.now() - 90 * 86400_000;
  const key = `request:${status}`, cursor = await cursorFor(ctx, key);
  const page = await ctx.db.query("hairRequests").withIndex("by_status_updated", q => q.eq("status", status).lte("updatedAt", cutoff)).paginate({ cursor: cursor?.cursor ?? null, numItems: 100 });
  for (const request of page.page) {
    if (await ctx.db.query("serviceBookings").withIndex("by_request", q => q.eq("requestId", request._id)).first()) continue;
    const reports = await ctx.db.query("marketplaceReports").withIndex("by_target", q => q.eq("targetType", "request").eq("targetId", request._id)).collect();
    if (reports.some(report => report.status === "pending")) continue;
    for (const media of await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).collect()) await removeRequestMedia(ctx, media._id);
    for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", request._id)).take(100)) await ctx.db.delete(grant._id);
    if (await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", request._id)).first()) continue;
    await ctx.scheduler.runAfter(0, internal.marketplaceCleanup.purgeRequestOffers, { requestId: request._id });
  }
  await saveCursor(ctx, key, page.isDone ? undefined : page.continueCursor);
} });

export const purgeRequestOffers = internalMutation({ args: { requestId: v.id("hairRequests") }, handler: async (ctx, { requestId }) => {
  const request = await ctx.db.get(requestId);
  if (!request || !["draft", "closed", "expired", "matched", "hidden"].includes(request.status) || request.updatedAt > Date.now() - 90 * 86400_000) return;
  if (await ctx.db.query("serviceBookings").withIndex("by_request", q => q.eq("requestId", requestId)).first()) return;
  const reports = await ctx.db.query("marketplaceReports").withIndex("by_target", q => q.eq("targetType", "request").eq("targetId", requestId)).collect();
  if (reports.some(report => report.status === "pending")) return;
  if (await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", requestId)).first()) return;
  if (await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", requestId)).first()) return;
  const page = await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", requestId)).paginate({ cursor: request.cleanupOfferCursor ?? null, numItems: 100 });
  for (const offer of page.page) {
    const offerReports = await ctx.db.query("marketplaceReports").withIndex("by_target", q => q.eq("targetType", "offer").eq("targetId", offer._id)).collect();
    if (offerReports.some(report => report.status === "pending")) continue;
    const contact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
    if (contact) await ctx.db.delete(contact._id);
    await ctx.db.delete(offer._id);
  }
  if (await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", requestId)).first()) {
    await ctx.db.patch(requestId, { cleanupOfferCursor: page.isDone ? undefined : page.continueCursor });
    return;
  }
  await ctx.db.delete(requestId);
} });
