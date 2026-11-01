import { ConvexError } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { previousOperation, rememberOperation, requireVersion } from "./marketplaceFoundation";
import { bookingsConflict, validPrice } from "../shared/marketplace/rules";
import { contactSchema } from "../shared/marketplace/contact";

export type AcceptArgs = { requestId: Id<"hairRequests">; offerId: Id<"stylistOffers">; expectedRequestVersion: number; expectedOfferVersion: number; idempotencyKey: string; contact: { phone?: string; wechat?: string }; consent: boolean };
const retention = 90 * 86400_000;
async function fingerprint(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

// This helper is not a Convex endpoint. Its caller must check the closed rollout
// gate and authenticated account before invoking it in the same mutation.
export async function acceptBooking(ctx: MutationCtx, customer: string, args: AcceptArgs) {
  const hash = await fingerprint([args.requestId, args.offerId, args.expectedRequestVersion, args.expectedOfferVersion, args.contact, args.consent]);
  const previous = await previousOperation(ctx, customer, "booking.accept", args.idempotencyKey, hash);
  if (previous !== null) {
    const bookingId = ctx.db.normalizeId("serviceBookings", previous);
    if (!bookingId) throw new ConvexError("IDEMPOTENCY_CONFLICT");
    return bookingId;
  }
  const parsedContact = contactSchema.safeParse(args.contact);
  if (!args.consent || !parsedContact.success) throw new ConvexError("CONTACT_CONSENT_REQUIRED");
  const request = await ctx.db.get(args.requestId), offer = await ctx.db.get(args.offerId), now = Date.now();
  if (!request || request.owner !== customer || !offer || offer.requestId !== request._id || !offer.stylist) throw new ConvexError("NOT_FOUND");
  requireVersion(request.version, args.expectedRequestVersion);
  requireVersion(offer.version, args.expectedOfferVersion);
  if (request.status !== "open" || !request.expiresAt || request.expiresAt <= now || offer.status !== "active" || offer.expiresAt <= now || offer.requestVersion !== request.version) throw new ConvexError("OFFER_EXPIRED");
  if (customer === offer.stylist) throw new ConvexError("SELF_BOOKING");
  if (await ctx.db.query("serviceBookings").withIndex("by_request", q => q.eq("requestId", request._id)).first()) throw new ConvexError("ALREADY_BOOKED");
  const [profile, profileVersion, deleted, stylistUser, blockA, blockB, offerContact] = await Promise.all([
    ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", offer.stylist)).unique(), ctx.db.get(offer.profileVersionId),
    ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", offer.stylist!)).unique(),
    ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", offer.stylist!)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", customer).eq("blocked", offer.stylist)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", offer.stylist).eq("blocked", customer)).unique(),
    ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique(),
  ]);
  if (deleted || stylistUser?.deleting || blockA || blockB || !profile || profile.status !== "approved" || !profile.accepting || !profile.visible || profile.approvedVersionId !== offer.profileVersionId || !profileVersion || profileVersion.reviewStatus !== "approved" || profileVersion.salon.region.cityCode !== request.region.cityCode) throw new ConvexError("STYLIST_UNAVAILABLE");
  if (!offerContact || offerContact.owner !== offer.stylist || offerContact.offerVersion !== offer.version || !contactSchema.safeParse({ phone: offerContact.phone, wechat: offerContact.wechat }).success) throw new ConvexError("CONTACT_CONSENT_REQUIRED");
  const start = offer.plan.start, end = start + offer.plan.durationMinutes * 60_000;
  if (!validPrice(offer.plan.price.minFen, offer.plan.price.maxFen, offer.plan.price.type)) throw new ConvexError("INVALID_OFFER");
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isInteger(offer.plan.durationMinutes) || offer.plan.durationMinutes < 15 || offer.plan.durationMinutes > 360 || start < now + 2 * 3600_000 || !request.availability.some(window => window.start <= start && end <= window.end)) throw new ConvexError("INVALID_TIME");
  // A single account may be a customer on one booking and a stylist on another.
  const [customerBookings, customerAsStylist, stylistBookings, stylistAsCustomer] = await Promise.all([
    ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", customer).lt("start", end)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", customer).lt("start", end + 15 * 60_000)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", offer.stylist).lt("start", end + 15 * 60_000)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", offer.stylist).lt("start", end + 15 * 60_000)).collect(),
  ]);
  const active = (status: string) => status === "confirmed" || status === "completion_pending";
  if (customerBookings.some(b => active(b.status) && bookingsConflict({ start, end }, b, false)) || [...customerAsStylist, ...stylistBookings, ...stylistAsCustomer].some(b => active(b.status) && bookingsConflict({ start, end }, b, true))) throw new ConvexError("TIME_CONFLICT");
  const bookingId = await ctx.db.insert("serviceBookings", { requestId: request._id, offerId: offer._id, customer, stylist: offer.stylist, status: "confirmed", currentRevision: 1, start, end, createdAt: now, updatedAt: now });
  await ctx.db.insert("bookingRevisions", { bookingId, version: 1, plan: offer.plan, salon: profileVersion.salon, stylistName: profileVersion.name, status: "accepted", createdAt: now, updatedAt: now });
  const contactExpiry = end + 30 * 86400_000;
  await ctx.db.insert("bookingContacts", { bookingId, owner: customer, ...parsedContact.data, consentVersion: 1, expiresAt: contactExpiry, createdAt: now, updatedAt: now });
  await ctx.db.insert("bookingContacts", { bookingId, owner: offer.stylist, ...(offerContact.phone ? { phone: offerContact.phone } : {}), ...(offerContact.wechat ? { wechat: offerContact.wechat } : {}), consentVersion: 1, expiresAt: contactExpiry, createdAt: now, updatedAt: now });
  await ctx.db.delete(offerContact._id);
  await ctx.db.patch(request._id, { status: "matched", bookingId, version: request.version + 1, updatedAt: now });
  await ctx.db.patch(offer._id, { status: "accepted", updatedAt: now });
  for (const other of await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", request._id).eq("status", "active")).collect()) if (other._id !== offer._id) {
    await ctx.db.patch(other._id, { status: "not_selected", updatedAt: now });
    const privateContact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", other._id)).unique();
    if (privateContact) await ctx.db.delete(privateContact._id);
    if (other.stylist) {
      const event = await ctx.db.insert("marketplaceEvents", { actor: customer, subjectType: "offer", subjectId: other._id, type: "offer_not_selected", version: other.version, createdAt: now, expiresAt: now + retention });
      await ctx.db.insert("notifications", { recipient: other.stylist, eventId: event, category: "offer_not_selected", subjectType: "offer", subjectId: other._id, createdAt: now, expiresAt: now + retention });
    }
  }
  const eventId = await ctx.db.insert("marketplaceEvents", { actor: customer, subjectType: "booking", subjectId: bookingId, type: "booking_confirmed", version: 1, createdAt: now, expiresAt: now + retention });
  for (const recipient of [customer, offer.stylist]) await ctx.db.insert("notifications", { recipient, eventId, category: "booking_confirmed", subjectType: "booking", subjectId: bookingId, createdAt: now, expiresAt: now + retention });
  await rememberOperation(ctx, customer, "booking.accept", args.idempotencyKey, hash, bookingId, now);
  return bookingId;
}
