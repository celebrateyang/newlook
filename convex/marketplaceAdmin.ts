import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { citiesForProvince, provinces } from "../shared/regions";
import { MARKETPLACE_IMPLEMENTATION_READY, previousOperation, rememberOperation, requireMarketplaceAdmin, requireVersion } from "./marketplaceFoundation";

const retentionMs = 90 * 24 * 60 * 60 * 1000;
export const settings = query({
  args: {},
  handler: async ctx => {
    await requireMarketplaceAdmin(ctx);
    const global = await ctx.db.query("marketplaceSettings").withIndex("by_key", q => q.eq("key", "global")).unique();
    return { global: global ?? { publishEnabled: false, offersEnabled: false, version: 0 }, implementationReady: MARKETPLACE_IMPLEMENTATION_READY };
  },
});

export const region = query({
  args: { cityCode: v.string() },
  handler: async (ctx, { cityCode }) => {
    await requireMarketplaceAdmin(ctx);
    return await ctx.db.query("marketplaceRegions").withIndex("by_city", q => q.eq("cityCode", cityCode)).unique();
  },
});

export const setGlobal = mutation({
  args: { publishEnabled: v.boolean(), offersEnabled: v.boolean(), reason: v.string(), expectedVersion: v.number(), idempotencyKey: v.string() },
  handler: async (ctx, args) => {
    const actor = await requireMarketplaceAdmin(ctx);
    const reason = args.reason.trim();
    if (reason.length < 1 || reason.length > 200) throw new ConvexError("INVALID_REASON");
    const fingerprint = JSON.stringify([args.publishEnabled, args.offersEnabled, reason, args.expectedVersion]);
    const previous = await previousOperation(ctx, actor, "settings.global", args.idempotencyKey, fingerprint);
    if (previous !== null) return Number(previous);
    const row = await ctx.db.query("marketplaceSettings").withIndex("by_key", q => q.eq("key", "global")).unique();
    requireVersion(row?.version ?? 0, args.expectedVersion);
    const now = Date.now(), version = args.expectedVersion + 1;
    const fields = { publishEnabled: args.publishEnabled, offersEnabled: args.offersEnabled, version, updatedAt: now };
    if (row) await ctx.db.patch(row._id, fields);
    else await ctx.db.insert("marketplaceSettings", { key: "global", ...fields, createdAt: now });
    await ctx.db.insert("marketplaceEvents", { actor, subjectType: "settings", subjectId: "global", type: "settings_changed", reason, version, createdAt: now, expiresAt: now + retentionMs });
    await rememberOperation(ctx, actor, "settings.global", args.idempotencyKey, fingerprint, String(version), now);
    return version;
  },
});

export const setRegion = mutation({
  args: { provinceCode: v.string(), cityCode: v.string(), enabled: v.boolean(), reason: v.string(), expectedVersion: v.number(), idempotencyKey: v.string() },
  handler: async (ctx, args) => {
    const actor = await requireMarketplaceAdmin(ctx);
    const reason = args.reason.trim();
    if (reason.length < 1 || reason.length > 200) throw new ConvexError("INVALID_REASON");
    if (!provinces.some(p => p.code === args.provinceCode) || !citiesForProvince(args.provinceCode).some(c => c.code === args.cityCode)) throw new ConvexError("INVALID_REGION");
    const fingerprint = JSON.stringify([args.provinceCode, args.cityCode, args.enabled, reason, args.expectedVersion]);
    const previous = await previousOperation(ctx, actor, "settings.region", args.idempotencyKey, fingerprint);
    if (previous !== null) return Number(previous);
    const row = await ctx.db.query("marketplaceRegions").withIndex("by_city", q => q.eq("cityCode", args.cityCode)).unique();
    requireVersion(row?.version ?? 0, args.expectedVersion);
    const now = Date.now(), version = args.expectedVersion + 1;
    if (row) await ctx.db.patch(row._id, { enabled: args.enabled, version, updatedAt: now });
    else await ctx.db.insert("marketplaceRegions", { cityCode: args.cityCode, enabled: args.enabled, version, createdAt: now, updatedAt: now });
    await ctx.db.insert("marketplaceEvents", { actor, subjectType: "region", subjectId: args.cityCode, type: "region_changed", reason, version, createdAt: now, expiresAt: now + retentionMs });
    await rememberOperation(ctx, actor, "settings.region", args.idempotencyKey, fingerprint, String(version), now);
    return version;
  },
});
