import type { MutationCtx } from "./_generated/server";
import { removeRequestMedia } from "./marketplaceMediaHelpers";

// Shared by explicit deletion and verified Clerk deletion. This runs inside the
// existing deletion transaction before the application's user row is removed.
export async function eraseMarketplaceAccount(ctx: MutationCtx, clerkId: string) {
  const now = Date.now();
  const [asCustomer, asStylist] = await Promise.all([
    ctx.db.query("serviceBookings").withIndex("by_customer_start", q => q.eq("customer", clerkId)).collect(),
    ctx.db.query("serviceBookings").withIndex("by_stylist_start", q => q.eq("stylist", clerkId)).collect(),
  ]);
  for (const booking of [...asCustomer, ...asStylist]) {
    const deletingStylist = booking.stylist === clerkId;
    const other = deletingStylist ? booking.customer : booking.stylist;
    const active = booking.status === "confirmed" || booking.status === "completion_pending";
    for (const contact of await ctx.db.query("bookingContacts").withIndex("by_booking_owner", q => q.eq("bookingId", booking._id)).collect()) await ctx.db.delete(contact._id);
    for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", booking.requestId)).collect()) if (grant.status !== "revoked") await ctx.db.patch(grant._id, { status: "revoked", updatedAt: now });
    for (const revision of await ctx.db.query("bookingRevisions").withIndex("by_booking_version", q => q.eq("bookingId", booking._id)).collect()) {
      const authoredByDeleted = revision.proposedBy === clerkId || (!revision.proposedBy && deletingStylist);
      const plan = authoredByDeleted ? { ...revision.plan, description: "", feasibility: "", adjustments: "", included: "", excluded: "" } : revision.plan;
      const salon = deletingStylist ? { name: "", address: "", region: { provinceCode: "", cityCode: "", districtCode: "" }, location: null } : revision.salon;
      await ctx.db.patch(revision._id, { plan, salon, stylistName: deletingStylist ? undefined : revision.stylistName, proposedBy: revision.proposedBy === clerkId ? undefined : revision.proposedBy, status: revision.status === "pending" ? "rejected" : revision.status, updatedAt: now });
    }
    await ctx.db.patch(booking._id, { ...(deletingStylist ? { stylist: undefined } : { customer: undefined }), ...(active ? { status: "cancelled" as const, cancellationCategory: "account_deleted" } : {}), cancelledBy: active || booking.cancelledBy === clerkId ? undefined : booking.cancelledBy, cancellationNote: active || booking.cancelledBy === clerkId ? undefined : booking.cancellationNote, completionBy: booking.completionBy === clerkId ? undefined : booking.completionBy, completionVersion: booking.completionBy === clerkId ? undefined : booking.completionVersion, pendingRevisionId: undefined, updatedAt: now });
    if (active && other) {
      const eventId = await ctx.db.insert("marketplaceEvents", { subjectType: "booking", subjectId: booking._id, type: "booking_account_deleted", version: booking.currentRevision, createdAt: now, expiresAt: now + 90 * 86400_000 });
      await ctx.db.insert("notifications", { recipient: other, eventId, category: "booking_cancelled", subjectType: "booking", subjectId: booking._id, createdAt: now, expiresAt: now + 90 * 86400_000 });
    }
  }
  for (const request of await ctx.db.query("hairRequests").withIndex("by_owner_created", q => q.eq("owner", clerkId)).collect()) {
    for (const media of await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).collect()) await removeRequestMedia(ctx, media._id);
    for (const offer of await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", request._id).eq("status", "active")).collect()) {
      await ctx.db.patch(offer._id, { status: "invalidated", updatedAt: now });
      const contact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
      if (contact) await ctx.db.delete(contact._id);
    }
    if (request.status === "draft") await ctx.db.delete(request._id);
    else await ctx.db.patch(request._id, { owner: undefined, title: "", description: "", currentLength: "", unacceptableChanges: "", region: { provinceCode: "", cityCode: "", districtCode: "" }, availability: [], budget: undefined, dailyStylingMinutes: undefined, adjacentAllowed: false, status: request.status === "open" ? "closed" : request.status, updatedAt: now });
  }
  for (const offer of await ctx.db.query("stylistOffers").withIndex("by_stylist_created", q => q.eq("stylist", clerkId)).collect()) {
    await ctx.db.patch(offer._id, { stylist: undefined, plan: { ...offer.plan, description: "", feasibility: "", adjustments: "", included: "", excluded: "" }, status: offer.status === "active" ? "invalidated" : offer.status, updatedAt: now });
  }
  for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_stylist", q => q.eq("stylist", clerkId)).collect()) await ctx.db.delete(grant._id);
  for (const block of await ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", clerkId)).collect()) await ctx.db.delete(block._id);
  for (const block of await ctx.db.query("marketplaceBlocks").withIndex("by_blocked", q => q.eq("blocked", clerkId)).collect()) await ctx.db.delete(block._id);
  for (const report of await ctx.db.query("marketplaceReports").withIndex("by_reporter", q => q.eq("reporter", clerkId)).collect()) await ctx.db.patch(report._id, { reporter: undefined, details: "", updatedAt: now });
}
