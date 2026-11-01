import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { marketplacePhotosEnabled, marketplaceEnabled, previousOperation, rememberOperation, requireMarketplaceIdentity, requireVersion } from "./marketplaceFoundation";
import { MARKETPLACE_DEFAULTS } from "../shared/marketplace/rules";
import { requestInputSchema, validAvailability } from "../shared/marketplace/request";
import { removeRequestMedia, validRequestMedia } from "./marketplaceMediaHelpers";

const service = v.union(v.literal("cut"), v.literal("perm"), v.literal("color"), v.literal("consultation"));
const fields = { title: v.string(), region: v.object({ provinceCode: v.string(), cityCode: v.string(), districtCode: v.string() }), services: v.array(service), description: v.string(), currentLength: v.string(), unacceptableChanges: v.string(), availability: v.array(v.object({ start: v.number(), end: v.number() })), budget: v.optional(v.object({ type: v.union(v.literal("fixed"), v.literal("range")), minFen: v.number(), maxFen: v.number() })), dailyStylingMinutes: v.optional(v.number()), adjacentAllowed: v.boolean() };
async function fingerprint(value: unknown) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export const save = mutation({ args: { requestId: v.optional(v.id("hairRequests")), ...fields, expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx);
  const { requestId, expectedVersion, idempotencyKey, ...input } = args;
  const hash = await fingerprint([requestId ?? null, input, expectedVersion]);
  const previous = await previousOperation(ctx, owner, "request.save", idempotencyKey, hash);
  if (previous !== null) return JSON.parse(previous) as { requestId: string; version: number };
  const parsed = requestInputSchema.safeParse(input);
  const now = Date.now();
  if (!parsed.success || !validAvailability(parsed.data.availability, now)) throw new ConvexError("INVALID_REQUEST");
  const existing = requestId ? await ctx.db.get(requestId) : null;
  if (requestId && (!existing || existing.owner !== owner)) throw new ConvexError("NOT_FOUND");
  requireVersion(existing?.version ?? 0, expectedVersion);
  if (existing && existing.status !== "draft" && existing.status !== "open") throw new ConvexError("REQUEST_CLOSED");
  if (existing?.status === "open" && (!existing.expiresAt || existing.expiresAt <= now)) throw new ConvexError("REQUEST_EXPIRED");
  if (existing?.status === "open" && !await marketplaceEnabled(ctx, "publish", parsed.data.region.cityCode)) throw new ConvexError("MARKETPLACE_CLOSED");
  const version = expectedVersion + 1;
  const id = existing ? existing._id : await ctx.db.insert("hairRequests", { owner, ...parsed.data, status: "draft", version, createdAt: now, updatedAt: now });
  if (existing) {
    await ctx.db.patch(existing._id, { ...parsed.data, version, updatedAt: now });
    // A changed request invalidates all outstanding offers in the same transaction.
    for (const offer of await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", existing._id).eq("status", "active")).collect()) {
      await ctx.db.patch(offer._id, { status: "invalidated", updatedAt: now });
      const contact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
      if (contact) await ctx.db.delete(contact._id);
    }
  }
  const result = { requestId: id, version };
  await rememberOperation(ctx, owner, "request.save", idempotencyKey, hash, JSON.stringify(result), now);
  return result;
} });

export const publish = mutation({ args: { requestId: v.id("hairRequests"), expectedVersion: v.number(), audienceConsent: v.boolean(), targetConsent: v.optional(v.boolean()), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx);
  const hash = await fingerprint([args.requestId, args.expectedVersion, args.audienceConsent, args.targetConsent ?? false]);
  const previous = await previousOperation(ctx, owner, "request.publish", args.idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  const request = await ctx.db.get(args.requestId), now = Date.now();
  if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
  requireVersion(request.version, args.expectedVersion);
  if (request.status !== "draft") throw new ConvexError("REQUEST_CLOSED");
  if (!args.audienceConsent || !validAvailability(request.availability, now)) throw new ConvexError("INVALID_REQUEST");
  if (!await marketplaceEnabled(ctx, "publish", request.region.cityCode)) throw new ConvexError("MARKETPLACE_CLOSED");
  const media = await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).collect();
  if (media.length && !marketplacePhotosEnabled()) throw new ConvexError("IMAGES_NOT_AVAILABLE");
  if (media.some(item => item.purpose === "target") && !args.targetConsent) throw new ConvexError("TARGET_CONSENT_REQUIRED");
  for (const item of media) {
    if (!await validRequestMedia(ctx, item, owner)) throw new ConvexError("INVALID_MEDIA");
    if (item.purpose === "target") await ctx.db.patch(item._id, { displayConsentAt: now, updatedAt: now });
  }
  const open = await ctx.db.query("hairRequests").withIndex("by_owner_status_expiry", q => q.eq("owner", owner).eq("status", "open").gt("expiresAt", now)).take(3);
  if (open.length >= 3) throw new ConvexError("REQUEST_LIMIT");
  const version = request.version + 1;
  await ctx.db.patch(request._id, { status: "open", version, expiresAt: now + MARKETPLACE_DEFAULTS.requestLifetimeMs, updatedAt: now });
  await rememberOperation(ctx, owner, "request.publish", args.idempotencyKey, hash, String(version), now);
  return version;
} });

export const close = mutation({ args: { requestId: v.id("hairRequests"), expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.requestId, args.expectedVersion]);
  const previous = await previousOperation(ctx, owner, "request.close", args.idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  const request = await ctx.db.get(args.requestId);
  if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
  requireVersion(request.version, args.expectedVersion);
  if (request.status !== "draft" && request.status !== "open") throw new ConvexError("REQUEST_CLOSED");
  const now = Date.now(), version = request.version + 1;
  await ctx.db.patch(request._id, { status: "closed", version, updatedAt: now });
  for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", request._id)).collect()) await ctx.db.patch(grant._id, { status: "revoked", updatedAt: now });
  for (const offer of await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", request._id).eq("status", "active")).collect()) {
    await ctx.db.patch(offer._id, { status: "invalidated", updatedAt: now });
    const contact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
    if (contact) await ctx.db.delete(contact._id);
  }
  await rememberOperation(ctx, owner, "request.close", args.idempotencyKey, hash, String(version), now);
  return version;
} });

export const deleteDraft = mutation({ args: { requestId: v.id("hairRequests"), expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.requestId, args.expectedVersion]);
  const previous = await previousOperation(ctx, owner, "request.deleteDraft", args.idempotencyKey, hash);
  if (previous !== null) return true;
  const request = await ctx.db.get(args.requestId);
  if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
  requireVersion(request.version, args.expectedVersion);
  if (request.status !== "draft") throw new ConvexError("REQUEST_CLOSED");
  for (const media of await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).collect()) await removeRequestMedia(ctx, media._id);
  await ctx.db.delete(request._id);
  await rememberOperation(ctx, owner, "request.deleteDraft", args.idempotencyKey, hash, "deleted", Date.now());
  return true;
} });

export const mine = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  const owner = await requireMarketplaceIdentity(ctx);
  const page = await ctx.db.query("hairRequests").withIndex("by_owner_created", q => q.eq("owner", owner)).order("desc").paginate(paginationOpts);
  const rows = await Promise.all(page.page.map(async item => {
    const media = await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", item._id)).collect();
    return { ...item, publishAllowed: await marketplaceEnabled(ctx, "publish", item.region.cityCode), mediaCount: media.length, targetMediaCount: media.filter(row => row.purpose === "target").length };
  }));
  return { ...page, page: rows };
} });

export const getMine = query({ args: { requestId: v.id("hairRequests") }, handler: async (ctx, { requestId }) => {
  const owner = await requireMarketplaceIdentity(ctx), request = await ctx.db.get(requestId);
  if (!request || request.owner !== owner) return null;
  return request;
} });

export const discover = query({ args: { cityCode: v.string(), paginationOpts: paginationOptsValidator }, handler: async (ctx, { cityCode, paginationOpts }) => {
  const stylist = await requireMarketplaceIdentity(ctx);
  if (!await marketplaceEnabled(ctx, "offers", cityCode)) throw new ConvexError("MARKETPLACE_CLOSED");
  const profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", stylist)).unique();
  const approved = profile?.approvedVersionId ? await ctx.db.get(profile.approvedVersionId) : null;
  if (!profile || profile.status !== "approved" || !profile.accepting || !profile.visible || !approved || approved.reviewStatus !== "approved" || approved.salon.region.cityCode !== cityCode) throw new ConvexError("NOT_ELIGIBLE");
  const page = await ctx.db.query("hairRequests").withIndex("by_city_status_created", q => q.eq("region.cityCode", cityCode).eq("status", "open")).order("desc").paginate(paginationOpts);
  const items = await Promise.all(page.page.map(async request => {
    if (!request.owner || request.owner === stylist || !request.expiresAt || request.expiresAt <= Date.now()) return null;
    const [a, b] = await Promise.all([ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", stylist).eq("blocked", request.owner)).unique(), ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", request.owner).eq("blocked", stylist)).unique()]);
    if (a || b) return null;
    const { _id, title, region, services, description, currentLength, unacceptableChanges, availability, budget, dailyStylingMinutes, adjacentAllowed, version, expiresAt } = request;
    const [media, grants] = await Promise.all([
      ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", _id)).collect(),
      ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", _id).eq("stylist", stylist)).collect(),
    ]);
    const visibleMedia = media.filter(item => item.active && item.owner === request.owner && (item.purpose !== "target" || !!item.displayConsentAt)).map(item => ({ id: item._id, purpose: item.purpose, status: grants.find(grant => grant.mediaId === item._id && grant.expiresAt > Date.now())?.status ?? null }));
    return { _id, title, region, services, description, currentLength, unacceptableChanges, availability, budget, dailyStylingMinutes, adjacentAllowed, version, expiresAt, media: visibleMedia };
  }));
  return { ...page, page: items.filter(item => item !== null) };
} });
