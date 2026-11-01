import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireMarketplaceAdmin, requireMarketplaceIdentity } from "./marketplaceFoundation";
import { ownsMedia } from "../shared/media";
import { queueMediaDeletion } from "./privacy";

async function verify(secret: string, signature: string, message: string) {
  if (!/^[a-f0-9]{64}$/.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, Uint8Array.from(signature.match(/.{2}/g)!, b => parseInt(b, 16)), new TextEncoder().encode(message));
}

export const register = mutation({ args: { key: v.string(), mimeType: v.string(), size: v.number(), width: v.number(), height: v.number(), kind: v.union(v.literal("real"), v.literal("ai")), consent: v.boolean(), issuedAt: v.number(), signature: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx), secret = process.env.SHARING_SIGNING_SECRET;
  if (!secret || secret.length < 32 || !Number.isSafeInteger(args.issuedAt) || Math.abs(Date.now() - args.issuedAt) > 30000 || !await verify(secret, args.signature, JSON.stringify(["newself-portfolio-register-v1", owner, args.key, args.mimeType, args.size, args.width, args.height, args.kind, args.consent, args.issuedAt]))) throw new ConvexError("INVALID_PROOF");
  if (!args.consent || !args.key.startsWith(`portfolios/user_${owner}/portfolio_`) || !ownsMedia(owner, args.key) || !["image/jpeg", "image/png", "image/webp"].includes(args.mimeType) || !Number.isSafeInteger(args.size) || args.size < 1 || args.size > 10 * 1024 * 1024 || !Number.isSafeInteger(args.width) || !Number.isSafeInteger(args.height) || args.width < 1 || args.height < 1 || args.width * args.height > 40_000_000) throw new ConvexError("INVALID_MEDIA");
  const object = await ctx.db.query("mediaObjects").withIndex("by_key", q => q.eq("r2Key", args.key)).unique();
  if (!object || object.clerkId !== owner || object.origin !== "registered" || await ctx.db.query("mediaDeletions").withIndex("by_key", q => q.eq("r2Key", args.key)).unique()) throw new ConvexError("INVALID_MEDIA");
  const existing = await ctx.db.query("portfolioAssets").withIndex("by_key", q => q.eq("r2Key", args.key)).unique();
  if (existing) { if (existing.owner !== owner || !existing.active || existing.kind !== args.kind) throw new ConvexError("INVALID_MEDIA"); return existing._id; }
  const now = Date.now();
  return await ctx.db.insert("portfolioAssets", { owner, r2Key: args.key, mimeType: args.mimeType, size: args.size, width: args.width, height: args.height, kind: args.kind, displayConsentAt: now, active: true, createdAt: now, updatedAt: now });
} });

export const mine = query({ args: {}, handler: async ctx => {
  const owner = await requireMarketplaceIdentity(ctx);
  const assets = await ctx.db.query("portfolioAssets").withIndex("by_owner", q => q.eq("owner", owner)).collect();
  return assets.filter(a => a.active).map(({ _id, kind }) => ({ id: _id, kind }));
} });

export const revoke = mutation({ args: { assetId: v.id("portfolioAssets") }, handler: async (ctx, { assetId }) => {
  const owner = await requireMarketplaceIdentity(ctx), asset = await ctx.db.get(assetId);
  if (!asset || asset.owner !== owner) throw new ConvexError("NOT_FOUND");
  if (!asset.active) return true;
  await ctx.db.patch(assetId, { active: false, updatedAt: Date.now() });
  await queueMediaDeletion(ctx, owner, asset.r2Key, "user_portfolio");
  return true;
} });

export const readKey = query({ args: { assetId: v.id("portfolioAssets"), issuedAt: v.number(), signature: v.string() }, handler: async (ctx, args) => {
  const viewer = await requireMarketplaceIdentity(ctx), secret = process.env.SHARING_SIGNING_SECRET;
  if (!secret || secret.length < 32 || !Number.isSafeInteger(args.issuedAt) || Math.abs(Date.now() - args.issuedAt) > 30000 || !await verify(secret, args.signature, `newself-portfolio-read-v1|${viewer}|${args.assetId}|${args.issuedAt}`)) return null;
  const asset = await ctx.db.get(args.assetId);
  if (!asset?.active || !asset.owner || !asset.displayConsentAt || !ownsMedia(asset.owner, asset.r2Key) || await ctx.db.query("mediaDeletions").withIndex("by_key", q => q.eq("r2Key", asset.r2Key)).unique() || await ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", asset.owner!)).unique()) return null;
  if (viewer !== asset.owner) {
    const profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", asset.owner!)).unique();
    if (!profile) return null;
    let admin = false;
    try { await requireMarketplaceAdmin(ctx); admin = true; } catch { /* not an administrator */ }
    if (!admin) {
      const [blockedByViewer, blockedByOwner] = await Promise.all([
        ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", viewer).eq("blocked", asset.owner!)).unique(),
        ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", asset.owner!).eq("blocked", viewer)).unique(),
      ]);
      if (blockedByViewer || blockedByOwner) return null;
    }
    const ids = admin ? [profile.pendingVersionId, profile.approvedVersionId] : profile.status === "approved" && profile.visible ? [profile.approvedVersionId] : [];
    let allowed = false;
    for (const id of ids) { const version = id ? await ctx.db.get(id) : null; if (version?.portfolioIds.includes(asset._id) && (admin || version.reviewStatus === "approved")) { allowed = true; break; } }
    if (!allowed) return null;
  }
  return asset.r2Key;
} });
