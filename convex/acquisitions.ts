import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { ACQUISITION_SIGNUP_WINDOW_MS, sanitizeAcquisition } from "../shared/acquisition";

const optionalLabel = v.optional(v.string());

/** Records the first-touch source once per account. Only accounts created within the sign-up window qualify. */
export const record = mutation({
  args: {
    referrerHost: optionalLabel,
    utmSource: optionalLabel,
    utmMedium: optionalLabel,
    utmCampaign: optionalLabel,
    utmContent: optionalLabel,
    utmTerm: optionalLabel,
    landingPath: optionalLabel,
    firstSeenAt: v.number(),
    signedUpAt: v.number(),
  },
  handler: async (ctx, { signedUpAt, ...input }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    const clerkId = identity.subject;
    if (await ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", clerkId)).unique()) return { recorded: false as const, reason: "deleted" as const };
    const now = Date.now();
    if (!Number.isFinite(signedUpAt) || signedUpAt > now + 60_000 || now - signedUpAt > ACQUISITION_SIGNUP_WINDOW_MS) return { recorded: false as const, reason: "not_new" as const };
    const clean = sanitizeAcquisition(input, now);
    if (!clean) throw new Error("Invalid acquisition");
    if (await ctx.db.query("userAcquisitions").withIndex("by_clerk_id", q => q.eq("clerkId", clerkId)).first()) return { recorded: false as const, reason: "exists" as const };
    await ctx.db.insert("userAcquisitions", { clerkId, ...clean, signedUpAt: Math.round(signedUpAt), createdAt: now });
    return { recorded: true as const };
  },
});
