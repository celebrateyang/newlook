import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMarketplaceIdentity } from "./marketplaceFoundation";

export const mine = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  const recipient = await requireMarketplaceIdentity(ctx);
  const result = await ctx.db.query("notifications").withIndex("by_recipient_created", q => q.eq("recipient", recipient)).order("desc").paginate(paginationOpts);
  return { ...result, page: result.page.filter(item => item.expiresAt > Date.now()).map(({ _id, category, subjectType, subjectId, readAt, createdAt }) => ({ _id, category, subjectType, subjectId, readAt, createdAt })) };
} });
export const unreadCount = query({ args: {}, handler: async ctx => {
  const recipient = await requireMarketplaceIdentity(ctx);
  const rows = await ctx.db.query("notifications").withIndex("by_recipient_read_expiry", q => q.eq("recipient", recipient).eq("readAt", undefined).gt("expiresAt", Date.now())).take(100);
  return rows.length;
} });
export const markRead = mutation({ args: { notificationId: v.id("notifications") }, handler: async (ctx, { notificationId }) => {
  const recipient = await requireMarketplaceIdentity(ctx), item = await ctx.db.get(notificationId);
  if (!item || item.recipient !== recipient || item.expiresAt <= Date.now()) throw new ConvexError("NOT_FOUND");
  if (!item.readAt) await ctx.db.patch(item._id, { readAt: Date.now() });
  return true;
} });
