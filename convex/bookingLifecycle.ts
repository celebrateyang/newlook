import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { previousOperation, rememberOperation, requireMarketplaceIdentity, requireVersion } from "./marketplaceFoundation";
import { bookingsConflict, validPrice } from "../shared/marketplace/rules";
import { contactSchema } from "../shared/marketplace/contact";

const day = 86400_000;
const planValidator = v.object({ description: v.string(), feasibility: v.string(), adjustments: v.string(), included: v.string(), excluded: v.string(), start: v.number(), durationMinutes: v.number(), price: v.object({ type: v.union(v.literal("fixed"), v.literal("range")), minFen: v.number(), maxFen: v.number() }) });
async function fingerprint(value: unknown) { const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value))); return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join(""); }
async function participant(ctx: MutationCtx, id: Id<"serviceBookings">, actor: string) {
  const booking = await ctx.db.get(id);
  if (!booking || (booking.customer !== actor && booking.stylist !== actor) || !booking.customer || !booking.stylist) throw new ConvexError("NOT_FOUND");
  return booking;
}
async function notify(ctx: MutationCtx, booking: Doc<"serviceBookings">, actor: string, type: string, version: number, reason?: string) {
  const now = Date.now(), recipient = actor === booking.customer ? booking.stylist : booking.customer;
  const eventId = await ctx.db.insert("marketplaceEvents", { actor, subjectType: "booking", subjectId: booking._id, type, version, ...(reason ? { reason } : {}), createdAt: now, expiresAt: now + 90 * day });
  if (recipient) await ctx.db.insert("notifications", { recipient, eventId, category: type, subjectType: "booking", subjectId: booking._id, createdAt: now, expiresAt: now + 90 * day });
}
async function revoke(ctx: MutationCtx, booking: Doc<"serviceBookings">) {
  for (const contact of await ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", booking._id)).collect()) await ctx.db.delete(contact._id);
  for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", booking.requestId)).collect()) if (grant.status !== "revoked") await ctx.db.patch(grant._id, { status: "revoked", updatedAt: Date.now() });
}
async function hasConflict(ctx: MutationCtx, booking: Doc<"serviceBookings">, start: number, end: number) {
  const buffer = 15 * 60_000;
  const [customer, customerAsStylist, stylist, stylistAsCustomer] = await Promise.all([
    ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", booking.customer).lt("start", end)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", booking.customer).lt("start", end + buffer)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", booking.stylist).lt("start", end + buffer)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", booking.stylist).lt("start", end + buffer)).collect(),
  ]);
  const active = (b: Doc<"serviceBookings">) => b._id !== booking._id && (b.status === "confirmed" || b.status === "completion_pending");
  return customer.some(b => active(b) && bookingsConflict({ start, end }, b, false)) || [...customerAsStylist, ...stylist, ...stylistAsCustomer].some(b => active(b) && bookingsConflict({ start, end }, b, true));
}

export const detail = query({ args: { bookingId: v.id("serviceBookings") }, handler: async (ctx, { bookingId }) => {
  const actor = await requireMarketplaceIdentity(ctx), booking = await ctx.db.get(bookingId);
  if (!booking || (booking.customer !== actor && booking.stylist !== actor)) return null;
  const other = actor === booking.customer ? booking.stylist : booking.customer;
  const deleted = other ? await ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", other)).unique() : null;
  const otherUser = other ? await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", other)).unique() : null;
  const summary = { _id: booking._id, requestId: booking.requestId, role: actor === booking.customer ? "customer" as const : "stylist" as const, status: booking.status, start: booking.start, end: booking.end, currentRevision: booking.currentRevision, pendingRevisionId: booking.pendingRevisionId, completionBy: booking.completionBy ? booking.completionBy === actor ? "self" as const : "other" as const : undefined, completionDisputed: booking.completionDisputed, completionArchivedAt: booking.completionArchivedAt, cancellationCategory: booking.cancellationCategory, cancellationNote: booking.cancellationNote };
  if (deleted || otherUser?.deleting) return { booking: summary, revisions: [] };
  const revisions = await ctx.db.query("bookingRevisions").withIndex("by_booking_version", q => q.eq("bookingId", bookingId)).order("desc").take(50);
  return { booking: summary, revisions: revisions.map(({ _id, version, plan, salon, stylistName, status, proposedBy, expiresAt, createdAt }) => ({ _id, version, plan, salon, stylistName, status, proposedBy: proposedBy ? proposedBy === actor ? "self" as const : "other" as const : undefined, expiresAt, createdAt })) };
} });

export const mine = query({ args: { role: v.union(v.literal("customer"), v.literal("stylist")), paginationOpts: paginationOptsValidator }, handler: async (ctx, { role, paginationOpts }) => {
  const actor = await requireMarketplaceIdentity(ctx);
  const page = role === "customer" ? await ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", actor)).order("desc").paginate(paginationOpts) : await ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", actor)).order("desc").paginate(paginationOpts);
  return { ...page, page: page.page.map(({ _id, status, start, end, currentRevision }) => ({ _id, status, start, end, currentRevision })) };
} });

export const contacts = query({ args: { bookingId: v.id("serviceBookings") }, handler: async (ctx, { bookingId }) => {
  const actor = await requireMarketplaceIdentity(ctx), booking = await ctx.db.get(bookingId);
  if (!booking || (booking.customer !== actor && booking.stylist !== actor) || !booking.customer || !booking.stylist) return null;
  if (booking.status !== "confirmed" && booking.status !== "completion_pending" || booking.end + 30 * day <= Date.now()) return null;
  const other = actor === booking.customer ? booking.stylist : booking.customer;
  const [a, b, mine, theirs, deleted, otherUser] = await Promise.all([
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", actor).eq("blocked", other)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", other).eq("blocked", actor)).unique(),
    ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", bookingId).eq("owner", actor)).unique(),
    ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", bookingId).eq("owner", other)).unique(),
    ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", other)).unique(),
    ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", other)).unique(),
  ]);
  if (a || b || deleted || otherUser?.deleting || !mine || !theirs || mine.revokedAt || theirs.revokedAt || mine.expiresAt <= Date.now() || theirs.expiresAt <= Date.now()) return null;
  return { phone: theirs.phone, wechat: theirs.wechat };
} });

export const updateContact = mutation({ args: { bookingId: v.id("serviceBookings"), expectedRevision: v.number(), contact: v.object({ phone: v.optional(v.string()), wechat: v.optional(v.string()) }), consent: v.boolean(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.bookingId, args.expectedRevision, args.contact, args.consent]);
  if (await previousOperation(ctx, actor, "booking.contact", args.idempotencyKey, hash) !== null) return true;
  const booking = await participant(ctx, args.bookingId, actor);
  requireVersion(booking.currentRevision, args.expectedRevision);
  if (booking.status !== "confirmed" && booking.status !== "completion_pending") throw new ConvexError("BOOKING_CLOSED");
  const parsed = contactSchema.safeParse(args.contact);
  if (!args.consent || !parsed.success) throw new ConvexError("CONTACT_CONSENT_REQUIRED");
  const other = actor === booking.customer ? booking.stylist! : booking.customer!;
  const [mine, theirs, blockedA, blockedB] = await Promise.all([
    ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", booking._id).eq("owner", actor)).unique(),
    ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", booking._id).eq("owner", other)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", actor).eq("blocked", other)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", other).eq("blocked", actor)).unique(),
  ]);
  const now = Date.now();
  if (!mine || !theirs || mine.revokedAt || theirs.revokedAt || mine.expiresAt <= now || theirs.expiresAt <= now || blockedA || blockedB) throw new ConvexError("NOT_FOUND");
  await ctx.db.patch(mine._id, { phone: parsed.data.phone, wechat: parsed.data.wechat, consentVersion: mine.consentVersion + 1, updatedAt: now });
  await notify(ctx, booking, actor, "booking_contact_changed", booking.currentRevision);
  await rememberOperation(ctx, actor, "booking.contact", args.idempotencyKey, hash, "ok", now);
  return true;
} });

export const cancel = mutation({ args: { bookingId: v.id("serviceBookings"), expectedRevision: v.number(), category: v.union(v.literal("schedule"), v.literal("change_of_plan"), v.literal("service_dispute"), v.literal("other")), note: v.optional(v.string()), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceIdentity(ctx), note = args.note?.trim(), hash = await fingerprint(note ? [args.bookingId, args.expectedRevision, args.category, note] : [args.bookingId, args.expectedRevision, args.category]);
  const previous = await previousOperation(ctx, actor, "booking.cancel", args.idempotencyKey, hash);
  if (previous !== null) return true;
  const booking = await participant(ctx, args.bookingId, actor); requireVersion(booking.currentRevision, args.expectedRevision);
  if (note && (note.length > 200 || /(?:1[3-9]\d{9}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/.test(note))) throw new ConvexError("INVALID_NOTE");
  if (booking.status === "cancelled" || booking.status === "completed") throw new ConvexError("BOOKING_CLOSED");
  const now = Date.now();
  if (booking.pendingRevisionId) { const pending = await ctx.db.get(booking.pendingRevisionId); if (pending?.status === "pending") await ctx.db.patch(pending._id, { status: "rejected", updatedAt: now }); }
  await ctx.db.patch(booking._id, { status: "cancelled", cancellationCategory: args.category, cancellationNote: note || undefined, cancelledBy: actor, completionBy: undefined, completionVersion: undefined, completionRequestedAt: undefined, completionReminderAt: undefined, completionArchivedAt: undefined, nextCompletionActionAt: undefined, pendingRevisionId: undefined, updatedAt: now });
  await revoke(ctx, booking); await notify(ctx, booking, actor, "booking_cancelled", booking.currentRevision, args.category);
  await rememberOperation(ctx, actor, "booking.cancel", args.idempotencyKey, hash, "ok", now); return true;
} });

export const complete = mutation({ args: { bookingId: v.id("serviceBookings"), expectedRevision: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.bookingId, args.expectedRevision]);
  const previous = await previousOperation(ctx, actor, "booking.complete", args.idempotencyKey, hash);
  if (previous !== null) return previous;
  const booking = await participant(ctx, args.bookingId, actor); requireVersion(booking.currentRevision, args.expectedRevision);
  if (booking.status !== "confirmed" && booking.status !== "completion_pending") throw new ConvexError("BOOKING_CLOSED");
  if (Date.now() < booking.start) throw new ConvexError("TOO_EARLY");
  if (booking.pendingRevisionId) {
    const pending = await ctx.db.get(booking.pendingRevisionId);
    if (pending?.status === "pending" && pending.expiresAt && pending.expiresAt > Date.now()) throw new ConvexError("CHANGE_PENDING");
    if (pending?.status === "pending") await ctx.db.patch(pending._id, { status: "expired", updatedAt: Date.now() });
    await ctx.db.patch(booking._id, { pendingRevisionId: undefined });
  }
  const now = Date.now();
  if (booking.status === "completion_pending") {
    if (booking.completionBy === actor || booking.completionVersion !== booking.currentRevision || !booking.completionBy) throw new ConvexError("ALREADY_CONFIRMED");
    await ctx.db.patch(booking._id, { status: "completed", nextCompletionActionAt: undefined, updatedAt: now }); await revoke(ctx, booking); await notify(ctx, booking, actor, "booking_completed", booking.currentRevision);
    await rememberOperation(ctx, actor, "booking.complete", args.idempotencyKey, hash, "completed", now); return "completed";
  }
  await ctx.db.patch(booking._id, { status: "completion_pending", completionBy: actor, completionVersion: booking.currentRevision, completionDisputed: false, completionRequestedAt: now, completionReminderAt: undefined, completionArchivedAt: undefined, nextCompletionActionAt: now + 7 * day, updatedAt: now });
  await notify(ctx, booking, actor, "completion_requested", booking.currentRevision);
  await rememberOperation(ctx, actor, "booking.complete", args.idempotencyKey, hash, "pending", now); return "pending";
} });

export const disputeCompletion = mutation({ args: { bookingId: v.id("serviceBookings"), expectedRevision: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.bookingId, args.expectedRevision]);
  if (await previousOperation(ctx, actor, "booking.dispute", args.idempotencyKey, hash) !== null) return true;
  const booking = await participant(ctx, args.bookingId, actor); requireVersion(booking.currentRevision, args.expectedRevision);
  if (booking.status !== "completion_pending" || !booking.completionBy || booking.completionBy === actor) throw new ConvexError("INVALID_TRANSITION");
  const now = Date.now(); await ctx.db.patch(booking._id, { status: "confirmed", completionBy: undefined, completionVersion: undefined, completionDisputed: true, completionRequestedAt: undefined, completionReminderAt: undefined, completionArchivedAt: undefined, nextCompletionActionAt: undefined, updatedAt: now });
  await notify(ctx, booking, actor, "completion_disputed", booking.currentRevision); await rememberOperation(ctx, actor, "booking.dispute", args.idempotencyKey, hash, "ok", now); return true;
} });

export const proposeChange = mutation({ args: { bookingId: v.id("serviceBookings"), expectedRevision: v.number(), plan: planValidator, idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.bookingId, args.expectedRevision, args.plan]);
  const previous = await previousOperation(ctx, actor, "booking.propose", args.idempotencyKey, hash);
  if (previous !== null) return previous;
  const booking = await participant(ctx, args.bookingId, actor); requireVersion(booking.currentRevision, args.expectedRevision);
  if (booking.status !== "confirmed" && booking.status !== "completion_pending") throw new ConvexError("BOOKING_CLOSED");
  const now = Date.now(), p = args.plan, texts = [p.description, p.feasibility, p.adjustments, p.included, p.excluded].map(s => s.trim());
  if (texts[0].length < 20 || texts[0].length > 1000 || texts.slice(1).some(s => !s || s.length > 500) || !validPrice(p.price.minFen, p.price.maxFen, p.price.type) || !Number.isSafeInteger(p.start) || !Number.isInteger(p.durationMinutes) || p.durationMinutes < 15 || p.durationMinutes > 360 || !Number.isSafeInteger(p.start + p.durationMinutes * 60_000)) throw new ConvexError("INVALID_CHANGE");
  if (p.start !== booking.start && (now >= booking.start || p.start < now + 2 * 3600_000)) throw new ConvexError("INVALID_TIME");
  if (booking.pendingRevisionId) {
    const pending = await ctx.db.get(booking.pendingRevisionId);
    if (pending?.status === "pending" && pending.expiresAt && pending.expiresAt > now) throw new ConvexError("CHANGE_PENDING");
    if (pending?.status === "pending") await ctx.db.patch(pending._id, { status: "expired", updatedAt: now });
  }
  const revisions = await ctx.db.query("bookingRevisions").withIndex("by_booking_version", q => q.eq("bookingId", booking._id).eq("version", booking.currentRevision)).collect();
  const current = revisions.find(row => row.status === "accepted");
  if (!current) throw new ConvexError("NOT_FOUND");
  const expiresAt = p.start !== booking.start ? Math.min(now + day, booking.start) : now + day;
  const revisionId = await ctx.db.insert("bookingRevisions", { bookingId: booking._id, version: booking.currentRevision + 1, plan: { ...p, description: texts[0], feasibility: texts[1], adjustments: texts[2], included: texts[3], excluded: texts[4] }, salon: current.salon, ...(current.stylistName ? { stylistName: current.stylistName } : {}), proposedBy: actor, status: "pending", expiresAt, createdAt: now, updatedAt: now });
  await ctx.db.patch(booking._id, { pendingRevisionId: revisionId, updatedAt: now }); await notify(ctx, booking, actor, "change_proposed", booking.currentRevision);
  await rememberOperation(ctx, actor, "booking.propose", args.idempotencyKey, hash, revisionId, now); return revisionId;
} });

export const decideChange = mutation({ args: { bookingId: v.id("serviceBookings"), revisionId: v.id("bookingRevisions"), expectedRevision: v.number(), decision: v.union(v.literal("accept"), v.literal("reject")), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.bookingId, args.revisionId, args.expectedRevision, args.decision]);
  const previous = await previousOperation(ctx, actor, "booking.decide", args.idempotencyKey, hash);
  if (previous !== null) return previous;
  const booking = await participant(ctx, args.bookingId, actor); requireVersion(booking.currentRevision, args.expectedRevision);
  if (booking.status !== "confirmed" && booking.status !== "completion_pending") throw new ConvexError("BOOKING_CLOSED");
  const pending = await ctx.db.get(args.revisionId), now = Date.now();
  if (!pending || booking.pendingRevisionId !== pending._id || pending.bookingId !== booking._id || pending.status !== "pending" || pending.proposedBy === actor || !pending.proposedBy) throw new ConvexError("NOT_FOUND");
  if (!pending.expiresAt || pending.expiresAt <= now) throw new ConvexError("CHANGE_EXPIRED");
  if (args.decision === "accept") {
    const start = pending.plan.start, end = start + pending.plan.durationMinutes * 60_000;
    if (start !== booking.start && (now >= booking.start || start < now + 2 * 3600_000)) throw new ConvexError("INVALID_TIME");
    if (await hasConflict(ctx, booking, start, end)) throw new ConvexError("TIME_CONFLICT");
    await ctx.db.patch(pending._id, { status: "accepted", updatedAt: now });
    await ctx.db.patch(booking._id, { currentRevision: pending.version, pendingRevisionId: undefined, start, end, status: "confirmed", completionBy: undefined, completionVersion: undefined, completionDisputed: false, completionRequestedAt: undefined, completionReminderAt: undefined, completionArchivedAt: undefined, nextCompletionActionAt: undefined, updatedAt: now });
    for (const contact of await ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", booking._id)).collect()) if (!contact.revokedAt && contact.expiresAt > now) await ctx.db.patch(contact._id, { expiresAt: end + 30 * day, updatedAt: now });
  } else {
    await ctx.db.patch(pending._id, { status: "rejected", updatedAt: now }); await ctx.db.patch(booking._id, { pendingRevisionId: undefined, updatedAt: now });
  }
  await notify(ctx, booking, actor, args.decision === "accept" ? "change_accepted" : "change_rejected", booking.currentRevision);
  await rememberOperation(ctx, actor, "booking.decide", args.idempotencyKey, hash, args.decision, now); return args.decision;
} });

// Expiry cannot complete a service. It only discards overdue private contact
// copies and leaves the last mutually accepted appointment unchanged.
export const expire = internalMutation({ args: {}, handler: async ctx => {
  const now = Date.now();
  for (const booking of await ctx.db.query("serviceBookings").withIndex("by_status_completion_action", q => q.eq("status", "completion_pending").gt("nextCompletionActionAt", 0).lte("nextCompletionActionAt", now)).take(100)) {
    if (!booking.completionRequestedAt || !booking.completionBy) continue;
    if (!booking.completionReminderAt) {
      await notify(ctx, booking, booking.completionBy, "completion_reminder", booking.currentRevision);
      await ctx.db.patch(booking._id, { completionReminderAt: now, nextCompletionActionAt: booking.completionRequestedAt + 30 * day, updatedAt: now });
    } else {
      // Archive the pending state for display only. Never mark the service completed.
      await ctx.db.patch(booking._id, { completionArchivedAt: now, nextCompletionActionAt: undefined, updatedAt: now });
    }
  }
  for (const contact of await ctx.db.query("bookingContacts").withIndex("by_expiry", q => q.lte("expiresAt", now)).take(100)) await ctx.db.delete(contact._id);
  for (const revision of await ctx.db.query("bookingRevisions").withIndex("by_status_expiry", q => q.eq("status", "pending").lte("expiresAt", now)).take(100)) {
    await ctx.db.patch(revision._id, { status: "expired", updatedAt: now });
    const booking = await ctx.db.get(revision.bookingId);
    if (booking?.pendingRevisionId === revision._id) {
      await ctx.db.patch(booking._id, { pendingRevisionId: undefined, updatedAt: now });
      if (revision.proposedBy && (revision.proposedBy === booking.customer || revision.proposedBy === booking.stylist)) await notify(ctx, booking, revision.proposedBy, "change_expired", booking.currentRevision);
    }
  }
} });
