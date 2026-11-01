import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { marketplaceEnabled, previousOperation, rememberOperation, requireMarketplaceIdentity, requireVersion } from "./marketplaceFoundation";
import { removeRequestMedia } from "./marketplaceMediaHelpers";
import { ownsMedia } from "../shared/media";

async function fingerprint(value: unknown) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

// Private draft associations only. Publication remains blocked until sharing,
// grant management, retention and live privacy acceptance are complete.
export const attach = mutation({
  args: { requestId: v.id("hairRequests"), expectedVersion: v.number(), idempotencyKey: v.string(), purpose: v.union(v.literal("target"), v.literal("current")), uploadId: v.optional(v.id("uploads")), resultId: v.optional(v.id("generationResults")) },
  handler: async (ctx, args) => {
    const owner = await requireMarketplaceIdentity(ctx);
    const hash = await fingerprint([args.requestId, args.expectedVersion, args.purpose, args.uploadId ?? null, args.resultId ?? null]);
    const previous = await previousOperation(ctx, owner, "request.media.attach", args.idempotencyKey, hash);
    if (previous !== null) return JSON.parse(previous) as { mediaId: string; version: number };
    const request = await ctx.db.get(args.requestId);
    if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
    requireVersion(request.version, args.expectedVersion);
    if (request.status !== "draft") throw new ConvexError("REQUEST_CLOSED");
    if (!!args.uploadId === !!args.resultId) throw new ConvexError("INVALID_MEDIA");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", owner)).unique();
    if (!user) throw new ConvexError("NOT_FOUND");
    let key: string;
    if (args.uploadId) {
      const upload = await ctx.db.get(args.uploadId);
      if (!upload || upload.userId !== user._id || (args.purpose === "target" ? upload.type !== "reference" : !["original", "side"].includes(upload.type))) throw new ConvexError("INVALID_MEDIA");
      key = upload.r2Key;
    } else {
      const result = args.resultId ? await ctx.db.get(args.resultId) : null;
      const generation = result ? await ctx.db.get(result.generationId) : null;
      if (args.purpose !== "target" || !result || !generation || generation.userId !== user._id || generation.status !== "completed" || !result.r2Key.startsWith(`generations/user_${owner}/gen_${generation._id}_`)) throw new ConvexError("INVALID_MEDIA");
      key = result.r2Key;
    }
    if (!ownsMedia(owner, key) || await ctx.db.query("mediaDeletions").withIndex("by_key", q => q.eq("r2Key", key)).unique()) throw new ConvexError("INVALID_MEDIA");
    const media = await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).collect();
    if (media.some(item => (args.uploadId && item.uploadId === args.uploadId) || (args.resultId && item.resultId === args.resultId))) throw new ConvexError("MEDIA_ALREADY_ATTACHED");
    if (media.filter(item => item.purpose === args.purpose).length >= 4) throw new ConvexError("MEDIA_LIMIT");
    const now = Date.now(), version = request.version + 1;
    const mediaId = await ctx.db.insert("requestMedia", { requestId: request._id, owner, ...(args.uploadId ? { uploadId: args.uploadId } : {}), ...(args.resultId ? { resultId: args.resultId } : {}), purpose: args.purpose, active: true, createdAt: now, updatedAt: now });
    await ctx.db.patch(request._id, { version, updatedAt: now });
    const response = { mediaId, version };
    await rememberOperation(ctx, owner, "request.media.attach", args.idempotencyKey, hash, JSON.stringify(response), now);
    return response;
  },
});

export const detach = mutation({
  args: { mediaId: v.id("requestMedia"), expectedVersion: v.number(), idempotencyKey: v.string() },
  handler: async (ctx, args) => {
    const owner = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.mediaId, args.expectedVersion]);
    const previous = await previousOperation(ctx, owner, "request.media.detach", args.idempotencyKey, hash);
    if (previous !== null) return Number(previous);
    const media = await ctx.db.get(args.mediaId), request = media ? await ctx.db.get(media.requestId) : null;
    if (!media || !request || media.owner !== owner || request.owner !== owner) throw new ConvexError("NOT_FOUND");
    requireVersion(request.version, args.expectedVersion);
    if (request.status !== "draft") throw new ConvexError("REQUEST_CLOSED");
    const now = Date.now(), version = request.version + 1;
    await removeRequestMedia(ctx, media._id);
    await ctx.db.patch(request._id, { version, updatedAt: now });
    await rememberOperation(ctx, owner, "request.media.detach", args.idempotencyKey, hash, String(version), now);
    return version;
  },
});

export const mine = query({ args: { requestId: v.id("hairRequests") }, handler: async (ctx, { requestId }) => {
  const owner = await requireMarketplaceIdentity(ctx), request = await ctx.db.get(requestId);
  if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
  const rows = await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", requestId)).collect();
  return rows.map(({ _id, uploadId, resultId, purpose, active }) => ({ _id, uploadId, resultId, purpose, active }));
} });

async function eligible(ctx: QueryCtx | MutationCtx, request: Doc<"hairRequests">, stylist: string) {
  if (!request.owner || request.owner === stylist) return false;
  const [profile, blockedByStylist, blockedByOwner] = await Promise.all([
    ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", stylist)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", stylist).eq("blocked", request.owner)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", request.owner).eq("blocked", stylist)).unique(),
  ]);
  if (!profile || profile.status !== "approved" || !profile.approvedVersionId || blockedByStylist || blockedByOwner) return false;
  const approved = await ctx.db.get(profile.approvedVersionId);
  if (!approved || approved.reviewStatus !== "approved") return false;
  if (request.status === "open") return approved.salon.region.cityCode === request.region.cityCode && !!request.expiresAt && request.expiresAt > Date.now() && profile.accepting && profile.visible && await marketplaceEnabled(ctx, "offers", request.region.cityCode);
  if (request.status === "matched" && request.bookingId) {
    const booking = await ctx.db.get(request.bookingId);
    return !!booking && booking.customer === request.owner && booking.stylist === stylist && (booking.status === "confirmed" || booking.status === "completion_pending");
  }
  return false;
}

// A request is scoped to a specific current photo and authenticated stylist.
// No account IDs are accepted from the client.
export const requestCurrent = mutation({ args: { mediaId: v.id("requestMedia"), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const stylist = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.mediaId]);
  const previous = await previousOperation(ctx, stylist, "photo.request", args.idempotencyKey, hash);
  if (previous !== null) return previous;
  const media = await ctx.db.get(args.mediaId), request = media ? await ctx.db.get(media.requestId) : null;
  if (!media || !media.active || media.purpose !== "current" || !request || media.owner !== request.owner || !await eligible(ctx, request, stylist)) throw new ConvexError("NOT_FOUND");
  const existing = (await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", request._id).eq("stylist", stylist)).collect()).find(grant => grant.mediaId === media._id);
  if (existing) throw new ConvexError("PHOTO_REQUEST_EXISTS");
  const now = Date.now();
  const grantId = await ctx.db.insert("requestPhotoGrants", { requestId: request._id, mediaId: media._id, owner: request.owner!, stylist, status: "requested", expiresAt: now + 7 * 86400_000, createdAt: now, updatedAt: now });
  const eventId = await ctx.db.insert("marketplaceEvents", { actor: stylist, subjectType: "request", subjectId: request._id, type: "photo_requested", version: request.version, createdAt: now, expiresAt: now + 90 * 86400_000 });
  await ctx.db.insert("notifications", { recipient: request.owner, eventId, category: "photo_requested", subjectType: "request", subjectId: request._id, createdAt: now, expiresAt: now + 90 * 86400_000 });
  await rememberOperation(ctx, stylist, "photo.request", args.idempotencyKey, hash, grantId, now);
  return grantId;
} });

export const decideCurrent = mutation({ args: { grantId: v.id("requestPhotoGrants"), approve: v.boolean(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.grantId, args.approve]);
  if (await previousOperation(ctx, owner, "photo.decide", args.idempotencyKey, hash) !== null) return true;
  const grant = await ctx.db.get(args.grantId), media = grant ? await ctx.db.get(grant.mediaId) : null, request = grant ? await ctx.db.get(grant.requestId) : null;
  if (!grant || grant.owner !== owner || !request || request.owner !== owner || !media || media.owner !== owner || media.requestId !== request._id) throw new ConvexError("NOT_FOUND");
  const now = Date.now();
  if (args.approve && (grant.status !== "requested" || grant.expiresAt <= now || !media.active || media.purpose !== "current" || !grant.stylist || !await eligible(ctx, request, grant.stylist))) throw new ConvexError("PHOTO_REQUEST_EXPIRED");
  await ctx.db.patch(grant._id, { status: args.approve ? "granted" : "revoked", updatedAt: now });
  if (grant.stylist) {
    const eventId = await ctx.db.insert("marketplaceEvents", { actor: owner, subjectType: "request", subjectId: request._id, type: args.approve ? "photo_granted" : "photo_revoked", version: request.version, createdAt: now, expiresAt: now + 90 * 86400_000 });
    await ctx.db.insert("notifications", { recipient: grant.stylist, eventId, category: args.approve ? "photo_granted" : "photo_revoked", subjectType: "request", subjectId: request._id, createdAt: now, expiresAt: now + 90 * 86400_000 });
  }
  await rememberOperation(ctx, owner, "photo.decide", args.idempotencyKey, hash, "ok", now);
  return true;
} });

export const forStylist = query({ args: { requestId: v.id("hairRequests") }, handler: async (ctx, { requestId }) => {
  const stylist = await requireMarketplaceIdentity(ctx), request = await ctx.db.get(requestId);
  if (!request || !await eligible(ctx, request, stylist)) throw new ConvexError("NOT_FOUND");
  const [media, grants] = await Promise.all([
    ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", requestId)).collect(),
    ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", requestId).eq("stylist", stylist)).collect(),
  ]);
  return media.filter(item => item.active && item.owner === request.owner && (item.purpose !== "target" || !!item.displayConsentAt)).map(item => ({ id: item._id, purpose: item.purpose, status: grants.find(grant => grant.mediaId === item._id && grant.expiresAt > Date.now())?.status ?? null }));
} });

export const requestsMine = query({ args: { requestId: v.id("hairRequests") }, handler: async (ctx, { requestId }) => {
  const owner = await requireMarketplaceIdentity(ctx), request = await ctx.db.get(requestId);
  if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
  const grants = await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", requestId)).take(100);
  return Promise.all(grants.map(async grant => {
    const profile = grant.stylist ? await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", grant.stylist)).unique() : null;
    const approved = profile?.approvedVersionId ? await ctx.db.get(profile.approvedVersionId) : null;
    return { id: grant._id, mediaId: grant.mediaId, status: grant.status, expiresAt: grant.expiresAt, stylistName: approved?.name ?? null, salonName: approved?.salon.name ?? null };
  }));
} });

// The server-only proof prevents a direct Convex caller from obtaining object
// keys. Authorisation is still independently checked against current state.
export const readKey = query({ args: { mediaId: v.id("requestMedia"), issuedAt: v.number(), signature: v.string() }, handler: async (ctx, args) => {
  const viewer = await requireMarketplaceIdentity(ctx), secret = process.env.SHARING_SIGNING_SECRET;
  if (!secret || secret.length < 32 || !/^[a-f0-9]{64}$/.test(args.signature) || !Number.isSafeInteger(args.issuedAt) || Math.abs(Date.now() - args.issuedAt) > 30_000) return null;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(args.signature.match(/.{2}/g)!, value => parseInt(value, 16));
  if (!await crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(`newself-marketplace-image-v1|${viewer}|${args.mediaId}|${args.issuedAt}`))) return null;
  const media = await ctx.db.get(args.mediaId), request = media ? await ctx.db.get(media.requestId) : null;
  if (!media || !media.active || !media.owner || !request || request.owner !== media.owner) return null;
  if (viewer !== media.owner) {
    if (!await eligible(ctx, request, viewer)) return null;
    if (media.purpose === "target") {
      if (!media.displayConsentAt) return null;
    } else {
      const grants = await ctx.db.query("requestPhotoGrants").withIndex("by_request_stylist", q => q.eq("requestId", request._id).eq("stylist", viewer)).collect();
      if (!grants.some(grant => grant.mediaId === media._id && grant.owner === media.owner && grant.status === "granted" && grant.expiresAt > Date.now())) return null;
    }
  }
  const ownerId = media.owner;
  const owner = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", ownerId)).unique();
  if (!owner || owner.deleting || await ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", ownerId)).unique()) return null;
  let objectKey: string;
  if (media.uploadId && !media.resultId) {
    const upload = await ctx.db.get(media.uploadId);
    if (!upload || upload.userId !== owner._id || (media.purpose === "target" ? upload.type !== "reference" : !["original", "side"].includes(upload.type))) return null;
    objectKey = upload.r2Key;
  } else if (media.resultId && !media.uploadId && media.purpose === "target") {
    const result = await ctx.db.get(media.resultId), generation = result ? await ctx.db.get(result.generationId) : null;
    if (!result || !generation || generation.userId !== owner._id || generation.status !== "completed" || !result.r2Key.startsWith(`generations/user_${media.owner}/gen_${generation._id}_`)) return null;
    objectKey = result.r2Key;
  } else return null;
  if (!ownsMedia(media.owner, objectKey) || await ctx.db.query("mediaDeletions").withIndex("by_key", q => q.eq("r2Key", objectKey)).unique()) return null;
  return objectKey;
} });
