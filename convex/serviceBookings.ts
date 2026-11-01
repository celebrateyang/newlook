import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { marketplacePhotosEnabled, marketplaceEnabled, requireMarketplaceIdentity } from "./marketplaceFoundation";
import { acceptBooking } from "./bookingCore";

// No booking can be created until the marketplace gate and all privacy work
// are complete. The accepted data is always read from the stored offer.
export const accept = mutation({
  args: { requestId: v.id("hairRequests"), offerId: v.id("stylistOffers"), expectedRequestVersion: v.number(), expectedOfferVersion: v.number(), idempotencyKey: v.string(), contact: v.object({ phone: v.optional(v.string()), wechat: v.optional(v.string()) }), consent: v.boolean() },
  handler: async (ctx, args) => {
    const customer = await requireMarketplaceIdentity(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request || request.owner !== customer) throw new ConvexError("NOT_FOUND");
    if (!await marketplaceEnabled(ctx, "offers", request.region.cityCode)) throw new ConvexError("MARKETPLACE_CLOSED");
    if (!marketplacePhotosEnabled() && await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).first()) throw new ConvexError("IMAGES_NOT_AVAILABLE");
    return acceptBooking(ctx, customer, args);
  },
});
