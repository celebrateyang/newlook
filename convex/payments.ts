import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { grantPaidCredits } from "./generationQuota";
import { creditProduct, fulfillMessage, MAX_PENDING_ORDERS_PER_HOUR, OUT_TRADE_NO_PATTERN, PAYMENT_ORDER_TTL_MS, STRIPE_SESSION_PATTERN } from "../shared/credits";

const FULFILL_SIGNATURE_WINDOW_MS = 5 * 60_000;


async function verifySignature(message: string, signature: string) {
  const secret = process.env.SHARING_SIGNING_SECRET;
  if (!secret || secret.length < 32 || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const bytes = new Uint8Array(signature.match(/../g)!.map(byte => Number.parseInt(byte, 16)));
  return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(message));
}

async function currentUser(ctx: MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthenticated");
  if (await ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique()) throw new Error("Account deletion requested");
  const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
  if (user?.deleting) throw new Error("Account deletion requested");
  return { identity, user };
}

export const createOrder = mutation({
  args: { productId: v.string(), outTradeNo: v.string(), provider: v.union(v.literal("wechat"), v.literal("stripe")) },
  handler: async (ctx, args) => {
    const { identity, user: existing } = await currentUser(ctx);
    const product = creditProduct(args.productId);
    if (!product || product.channel !== args.provider) throw new ConvexError({ code: "INVALID_PRODUCT" });
    if (!OUT_TRADE_NO_PATTERN.test(args.outTradeNo)) throw new Error("Invalid order number");
    const now = Date.now();
    let userId = existing?._id;
    if (!userId) userId = await ctx.db.insert("users", { clerkId: identity.subject, locale: "zh", credits: 0, createdAt: now });
    const recent = await ctx.db.query("orders").withIndex("by_user", q => q.eq("userId", userId)).order("desc").take(MAX_PENDING_ORDERS_PER_HOUR);
    if (recent.length >= MAX_PENDING_ORDERS_PER_HOUR && recent.every(order => order.status === "pending" && order.createdAt > now - 3_600_000)) throw new ConvexError({ code: "TOO_MANY_ORDERS" });
    if (await ctx.db.query("orders").withIndex("by_out_trade_no", q => q.eq("outTradeNo", args.outTradeNo)).unique()) throw new Error("Duplicate order number");
    await ctx.db.insert("orders", { userId, provider: args.provider, outTradeNo: args.outTradeNo, productId: product.id, amount: product.amount, currency: product.currency, credits: product.credits, status: "pending", expiresAt: now + PAYMENT_ORDER_TTL_MS, createdAt: now });
    return { outTradeNo: args.outTradeNo, amount: product.amount, currency: product.currency, credits: product.credits, expiresAt: now + PAYMENT_ORDER_TTL_MS };
  },
});

export const attachCheckout = mutation({
  args: { outTradeNo: v.string(), codeUrl: v.string() },
  handler: async (ctx, args) => {
    const { user } = await currentUser(ctx);
    const order = await ctx.db.query("orders").withIndex("by_out_trade_no", q => q.eq("outTradeNo", args.outTradeNo)).unique();
    if (!user || !order || order.userId !== user._id || order.status !== "pending" || !args.codeUrl.startsWith("weixin://") || args.codeUrl.length > 500) throw new Error("Order not found");
    await ctx.db.patch(order._id, { codeUrl: args.codeUrl, updatedAt: Date.now() });
  },
});

/** Remembers the Stripe Checkout Session so the server can look the payment up if the webhook is late. */
export const attachStripeSession = mutation({
  args: { outTradeNo: v.string(), sessionId: v.string() },
  handler: async (ctx, args) => {
    const { user } = await currentUser(ctx);
    const order = await ctx.db.query("orders").withIndex("by_out_trade_no", q => q.eq("outTradeNo", args.outTradeNo)).unique();
    if (!user || !order || order.userId !== user._id || order.provider !== "stripe" || order.status !== "pending" || !STRIPE_SESSION_PATTERN.test(args.sessionId)) throw new Error("Order not found");
    await ctx.db.patch(order._id, { checkoutSessionId: args.sessionId, updatedAt: Date.now() });
  },
});

export const orderMine = query({
  args: { outTradeNo: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const order = await ctx.db.query("orders").withIndex("by_out_trade_no", q => q.eq("outTradeNo", args.outTradeNo)).unique();
    if (!user || !order || order.userId !== user._id) return null;
    return { outTradeNo: order.outTradeNo, provider: order.provider, productId: order.productId, amount: order.amount, currency: order.currency, credits: order.credits, status: order.status, paidAt: order.paidAt, expiresAt: order.expiresAt, checkoutSessionId: order.checkoutSessionId };
  },
});

/** Called by the server after it verified the provider's notification or query. Idempotent. */
export const fulfill = mutation({
  args: { outTradeNo: v.string(), providerTransactionId: v.string(), amount: v.number(), currency: v.string(), paidAt: v.number(), issuedAt: v.number(), signature: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    if (!Number.isSafeInteger(args.issuedAt) || Math.abs(now - args.issuedAt) > FULFILL_SIGNATURE_WINDOW_MS || !await verifySignature(fulfillMessage(args), args.signature)) throw new ConvexError({ code: "INVALID_PROOF" });
    const order = await ctx.db.query("orders").withIndex("by_out_trade_no", q => q.eq("outTradeNo", args.outTradeNo)).unique();
    if (!order) return { ok: false as const, code: "ORDER_NOT_FOUND" as const };
    if (order.status === "paid") return { ok: true as const, code: "ALREADY_PAID" as const };
    if (order.amount !== args.amount || order.currency !== args.currency) {
      await ctx.db.patch(order._id, { mismatch: `${args.currency} ${args.amount} (${args.providerTransactionId})`, updatedAt: now });
      return { ok: false as const, code: "AMOUNT_MISMATCH" as const };
    }
    await ctx.db.patch(order._id, { status: "paid", providerTransactionId: args.providerTransactionId, paidAt: args.paidAt, codeUrl: undefined, updatedAt: now });
    const user = order.userId ? await ctx.db.get(order.userId) : null;
    if (user && !user.deleting) await grantPaidCredits(ctx, user._id, order.credits, order._id, now);
    return { ok: true as const, code: "PAID" as const };
  },
});
