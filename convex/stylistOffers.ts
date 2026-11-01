import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { marketplacePhotosEnabled, marketplaceEnabled, previousOperation, rememberOperation, requireMarketplaceIdentity, requireVersion } from "./marketplaceFoundation";
import { offerExpiry, validPrice } from "../shared/marketplace/rules";
import { contactSchema } from "../shared/marketplace/contact";

const plan = v.object({ description: v.string(), feasibility: v.string(), adjustments: v.string(), included: v.string(), excluded: v.string(), start: v.number(), durationMinutes: v.number(), price: v.object({ type: v.union(v.literal("fixed"), v.literal("range")), minFen: v.number(), maxFen: v.number() }) });
async function fingerprint(value: unknown) { const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value))); return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join(""); }
const day = 86400_000;

export const submit = mutation({ args: { requestId: v.id("hairRequests"), expectedRequestVersion: v.number(), expectedOfferVersion: v.number(), plan, contact: v.object({ phone: v.optional(v.string()), wechat: v.optional(v.string()) }), consent: v.boolean(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const stylist = await requireMarketplaceIdentity(ctx), request = await ctx.db.get(args.requestId);
  if (!request || !request.owner) throw new ConvexError("NOT_FOUND");
  if (!await marketplaceEnabled(ctx, "offers", request.region.cityCode)) throw new ConvexError("MARKETPLACE_CLOSED");
  if (!marketplacePhotosEnabled() && await ctx.db.query("requestMedia").withIndex("by_request", q => q.eq("requestId", request._id)).first()) throw new ConvexError("IMAGES_NOT_AVAILABLE");
  const hash = await fingerprint([args.requestId, args.expectedRequestVersion, args.expectedOfferVersion, args.plan, args.contact, args.consent]);
  const previous = await previousOperation(ctx, stylist, "offer.submit", args.idempotencyKey, hash);
  if (previous !== null) return JSON.parse(previous) as { offerId: string; version: number };
  const now = Date.now(), p = args.plan, contact = contactSchema.safeParse(args.contact);
  if (!args.consent || !contact.success) throw new ConvexError("CONTACT_CONSENT_REQUIRED");
  const texts = [p.description, p.feasibility, p.adjustments, p.included, p.excluded].map(s => s.trim());
  if (texts[0].length < 20 || texts[0].length > 1000 || texts.slice(1).some(s => !s || s.length > 500) || /(?:1[3-9]\d{9}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/.test(texts.join(" ")) || !validPrice(p.price.minFen, p.price.maxFen, p.price.type) || !Number.isSafeInteger(p.start) || !Number.isInteger(p.durationMinutes) || p.durationMinutes < 15 || p.durationMinutes > 360) throw new ConvexError("INVALID_OFFER");
  if (request.owner === stylist || request.status !== "open" || !request.expiresAt || request.expiresAt <= now) throw new ConvexError("NOT_FOUND");
  requireVersion(request.version, args.expectedRequestVersion);
  const end = p.start + p.durationMinutes * 60_000;
  if (!Number.isSafeInteger(end) || !request.availability.some(window => window.start <= p.start && end <= window.end)) throw new ConvexError("INVALID_TIME");
  let expiresAt: number;
  try { expiresAt = offerExpiry(now, request.expiresAt, p.start); } catch { throw new ConvexError("INVALID_TIME"); }
  const [profile, blockedA, blockedB, customerDeleted, customerUser] = await Promise.all([
    ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", stylist)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", stylist).eq("blocked", request.owner)).unique(),
    ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", request.owner).eq("blocked", stylist)).unique(),
    ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", request.owner!)).unique(),
    ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", request.owner!)).unique(),
  ]);
  const approved = profile?.approvedVersionId ? await ctx.db.get(profile.approvedVersionId) : null;
  if (blockedA || blockedB || customerDeleted || customerUser?.deleting || !profile || profile.status !== "approved" || !profile.accepting || !profile.visible || !approved || approved.reviewStatus !== "approved" || approved.salon.region.cityCode !== request.region.cityCode) throw new ConvexError("NOT_ELIGIBLE");
  const old = await ctx.db.query("stylistOffers").withIndex("by_request_stylist", q => q.eq("requestId", request._id).eq("stylist", stylist)).unique();
  requireVersion(old?.version ?? 0, args.expectedOfferVersion);
  if (old && old.status !== "active" && old.status !== "withdrawn" && old.status !== "expired" && old.status !== "invalidated") throw new ConvexError("OFFER_CLOSED");
  const active = await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", request._id).eq("status", "active")).filter(q => q.gt(q.field("expiresAt"), now)).take(11);
  if (active.filter(row => row._id !== old?._id).length >= 10) throw new ConvexError("OFFER_LIMIT");
  const isNew = !old || old.status !== "active" || old.expiresAt <= now;
  if (isNew) {
    const dayStart = Math.floor((now + 8 * 3600_000) / day) * day - 8 * 3600_000;
    const quota = await ctx.db.query("marketplaceOfferQuotas").withIndex("by_stylist_day", q => q.eq("stylist", stylist).eq("dayStart", dayStart)).unique();
    if ((quota?.used ?? 0) >= 10) throw new ConvexError("OFFER_DAILY_LIMIT");
    if (quota) await ctx.db.patch(quota._id, { used: quota.used + 1 }); else await ctx.db.insert("marketplaceOfferQuotas", { stylist, dayStart, used: 1 });
  }
  const version = args.expectedOfferVersion + 1, sanitized = { ...p, description: texts[0], feasibility: texts[1], adjustments: texts[2], included: texts[3], excluded: texts[4] };
  const fields = { requestVersion: request.version, version, profileVersionId: approved._id, plan: sanitized, status: "active" as const, expiresAt, updatedAt: now };
  const offerId = old?._id ?? await ctx.db.insert("stylistOffers", { requestId: request._id, stylist, ...fields, createdAt: now });
  if (old) await ctx.db.patch(old._id, fields);
  const priorContact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offerId)).unique();
  if (priorContact) await ctx.db.delete(priorContact._id);
  await ctx.db.insert("offerContacts", { offerId, owner: stylist, offerVersion: version, ...contact.data, consentAt: now, createdAt: now });
  const eventId = await ctx.db.insert("marketplaceEvents", { actor: stylist, subjectType: "offer", subjectId: offerId, type: "offer_submitted", version, createdAt: now, expiresAt: now + 90 * day });
  await ctx.db.insert("notifications", { recipient: request.owner, eventId, category: "offer_submitted", subjectType: "request", subjectId: request._id, createdAt: now, expiresAt: now + 90 * day });
  const result = { offerId, version };
  await rememberOperation(ctx, stylist, "offer.submit", args.idempotencyKey, hash, JSON.stringify(result), now);
  return result;
} });

export const withdraw = mutation({ args: { offerId: v.id("stylistOffers"), expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const stylist = await requireMarketplaceIdentity(ctx), hash = await fingerprint([args.offerId, args.expectedVersion]);
  const previous = await previousOperation(ctx, stylist, "offer.withdraw", args.idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  const offer = await ctx.db.get(args.offerId);
  if (!offer || offer.stylist !== stylist) throw new ConvexError("NOT_FOUND");
  requireVersion(offer.version, args.expectedVersion);
  if (offer.status !== "active") throw new ConvexError("OFFER_CLOSED");
  const now = Date.now(), version = offer.version + 1;
  await ctx.db.patch(offer._id, { status: "withdrawn", version, updatedAt: now });
  const privateContact = await ctx.db.query("offerContacts").withIndex("by_offer", q => q.eq("offerId", offer._id)).unique();
  if (privateContact) await ctx.db.delete(privateContact._id);
  const request = await ctx.db.get(offer.requestId);
  if (request?.owner) {
    const eventId = await ctx.db.insert("marketplaceEvents", { actor: stylist, subjectType: "offer", subjectId: offer._id, type: "offer_withdrawn", version, createdAt: now, expiresAt: now + 90 * day });
    await ctx.db.insert("notifications", { recipient: request.owner, eventId, category: "offer_withdrawn", subjectType: "request", subjectId: request._id, createdAt: now, expiresAt: now + 90 * day });
  }
  await rememberOperation(ctx, stylist, "offer.withdraw", args.idempotencyKey, hash, String(version), now);
  return version;
} });

export const forRequest = query({ args: { requestId: v.id("hairRequests"), paginationOpts: paginationOptsValidator }, handler: async (ctx, { requestId, paginationOpts }) => {
  const owner = await requireMarketplaceIdentity(ctx), request = await ctx.db.get(requestId);
  if (!request || request.owner !== owner) throw new ConvexError("NOT_FOUND");
  const page = await ctx.db.query("stylistOffers").withIndex("by_request_status", q => q.eq("requestId", requestId).eq("status", "active")).paginate(paginationOpts);
  const items = await Promise.all(page.page.map(async offer => {
    if (!offer.stylist || offer.expiresAt <= Date.now() || offer.requestVersion !== request.version) return null;
    const [profile, version, blockedA, blockedB] = await Promise.all([
      ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", offer.stylist)).unique(), ctx.db.get(offer.profileVersionId),
      ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", owner).eq("blocked", offer.stylist)).unique(),
      ctx.db.query("marketplaceBlocks").withIndex("by_pair", q => q.eq("blocker", offer.stylist).eq("blocked", owner)).unique(),
    ]);
    if (blockedA || blockedB || !profile || profile.status !== "approved" || !profile.accepting || !profile.visible || profile.approvedVersionId !== offer.profileVersionId || !version || version.reviewStatus !== "approved") return null;
    const assets = await Promise.all(version.portfolioIds.map(id => ctx.db.get(id)));
    return { _id: offer._id, version: offer.version, plan: offer.plan, expiresAt: offer.expiresAt, stylist: { name: version.name, salon: version.salon.name, address: version.salon.address, region: version.salon.region, portfolio: assets.filter(a => a?.active && a.owner === profile.owner).map(a => ({ id: a!._id, kind: a!.kind })) } };
  }));
  return { ...page, page: items.filter(item => item !== null) };
} });

export const mine = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  const stylist = await requireMarketplaceIdentity(ctx);
  const page = await ctx.db.query("stylistOffers").withIndex("by_stylist_created", q => q.eq("stylist", stylist)).order("desc").paginate(paginationOpts);
  return { ...page, page: page.page.map(({ _id, requestId, version, requestVersion, profileVersionId, plan, status, expiresAt, createdAt }) => ({ _id, requestId, version, requestVersion, profileVersionId, plan, status, expiresAt, createdAt })) };
} });

export const currentForRequests = query({ args: { requestIds: v.array(v.id("hairRequests")) }, handler: async (ctx, { requestIds }) => {
  const stylist = await requireMarketplaceIdentity(ctx);
  if (requestIds.length > 20) throw new ConvexError("INVALID_REQUEST");
  const offers = await Promise.all(requestIds.map(requestId => ctx.db.query("stylistOffers").withIndex("by_request_stylist", q => q.eq("requestId", requestId).eq("stylist", stylist)).unique()));
  return offers.filter(offer => offer !== null).map(({ requestId, version, status }) => ({ requestId, version, status }));
} });
