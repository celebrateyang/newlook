import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { previousOperation, rememberOperation, requireMarketplaceAdmin, requireMarketplaceIdentity } from "./marketplaceFoundation";

const retention = 90 * 86400_000;
async function fingerprint(value: unknown) { const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value))); return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join(""); }
// First exposure is limited to a known booking participant; no raw account ID
// is accepted from the browser. Unblocking never recreates old grants.
export const blockFromBooking = mutation({ args: { bookingId: v.id("serviceBookings") }, handler: async (ctx, { bookingId }) => {
  const actor = await requireMarketplaceIdentity(ctx), booking = await ctx.db.get(bookingId);
  if (!booking || !booking.customer || !booking.stylist || (actor !== booking.customer && actor !== booking.stylist)) throw new ConvexError("NOT_FOUND");
  const other = actor === booking.customer ? booking.stylist : booking.customer, now = Date.now();
  const existing = await ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", actor).eq("blocked", other)).unique();
  if (!existing) await ctx.db.insert("marketplaceBlocks", { blocker: actor, blocked: other, createdAt: now });
  for (const [stylist, owner] of [[actor, other], [other, actor]]) {
    for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_stylist", q => q.eq("stylist", stylist)).collect()) if (grant.owner === owner && grant.status !== "revoked") await ctx.db.patch(grant._id, { status: "revoked", updatedAt: now });
  }
  const [asCustomer, asStylist] = await Promise.all([
    ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", actor)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", actor)).collect(),
  ]);
  for (const row of [...asCustomer, ...asStylist]) {
    if (!((row.customer === actor && row.stylist === other) || (row.customer === other && row.stylist === actor))) continue;
    for (const contact of await ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", row._id)).collect()) await ctx.db.delete(contact._id);
    for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", row.requestId).eq("stylist", row.stylist)).collect()) if (grant.status !== "revoked") await ctx.db.patch(grant._id, { status: "revoked", updatedAt: now });
  }
  return true;
} });

export const unblockFromBooking = mutation({ args: { bookingId: v.id("serviceBookings") }, handler: async (ctx, { bookingId }) => {
  const actor = await requireMarketplaceIdentity(ctx), booking = await ctx.db.get(bookingId);
  if (!booking || !booking.customer || !booking.stylist || (actor !== booking.customer && actor !== booking.stylist)) throw new ConvexError("NOT_FOUND");
  const other = actor === booking.customer ? booking.stylist : booking.customer;
  const existing = await ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", actor).eq("blocked", other)).unique();
  if (existing) await ctx.db.delete(existing._id);
  return true;
} });

export const pendingReports = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  await requireMarketplaceAdmin(ctx);
  return ctx.db.query("marketplaceReports").withIndex("by_status_created", q => q.eq("status", "pending")).paginate(paginationOpts);
} });

export const reportBooking = mutation({ args: { bookingId: v.id("serviceBookings"), category: v.union(v.literal("false_profile"), v.literal("harassment"), v.literal("no_show"), v.literal("service_dispute"), v.literal("other")), details: v.string(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const reporter = await requireMarketplaceIdentity(ctx), booking = await ctx.db.get(args.bookingId), details = args.details.trim(), hash = await fingerprint([args.bookingId, args.category, details]);
  const previous = await previousOperation(ctx, reporter, "booking.report", args.idempotencyKey, hash);
  if (previous !== null) return previous;
  if (!booking || (booking.customer !== reporter && booking.stylist !== reporter)) throw new ConvexError("NOT_FOUND");
  if (details.length > 500) throw new ConvexError("INVALID_REPORT");
  const now = Date.now();
  const id = await ctx.db.insert("marketplaceReports", { reporter, targetType: "booking", targetId: booking._id, reason: args.category, details, status: "pending", createdAt: now, updatedAt: now });
  await rememberOperation(ctx, reporter, "booking.report", args.idempotencyKey, hash, id, now); return id;
} });

export const resolveReport = mutation({ args: { reportId: v.id("marketplaceReports"), resolution: v.string(), idempotencyKey: v.string() }, handler: async (ctx, { reportId, resolution, idempotencyKey }) => {
  const actor = await requireMarketplaceAdmin(ctx), report = await ctx.db.get(reportId), reason = resolution.trim(), hash = await fingerprint([reportId, reason]);
  if (await previousOperation(ctx, actor, "booking.resolveReport", idempotencyKey, hash) !== null) return true;
  if (!report) throw new ConvexError("NOT_FOUND");
  if (!reason || reason.length > 500) throw new ConvexError("INVALID_REPORT");
  if (report.status !== "pending") throw new ConvexError("REPORT_CLOSED");
  const now = Date.now();
  await ctx.db.patch(report._id, { status: "resolved", resolution: reason, updatedAt: now });
  await ctx.db.insert("marketplaceEvents", { actor, subjectType: "report", subjectId: report._id, type: "report_resolved", version: 1, createdAt: now, expiresAt: now + retention });
  await rememberOperation(ctx, actor, "booking.resolveReport", idempotencyKey, hash, "ok", now);
  return true;
} });
