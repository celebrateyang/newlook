import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { previousOperation, rememberOperation, requireMarketplaceAdmin, requireMarketplaceIdentity, requireVersion, MARKETPLACE_IMPLEMENTATION_READY } from "./marketplaceFoundation";
import { resolveRegion } from "../shared/regions";
import { validPrice } from "../shared/marketplace/rules";
import { stylistSpecialties } from "./stylistApplicationFields";

const service = v.union(v.literal("cut"), v.literal("perm"), v.literal("color"), v.literal("consultation"));
const referencePrice = v.optional(v.object({ type: v.union(v.literal("fixed"), v.literal("range")), minFen: v.number(), maxFen: v.number() }));
const retention = 90 * 86400_000;
async function fingerprint(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export const mine = query({ args: {}, handler: async ctx => {
  const owner = await requireMarketplaceIdentity(ctx);
  const profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", owner)).unique();
  if (!profile) return null;
  return { profile, draft: profile.draftVersionId ? await ctx.db.get(profile.draftVersionId) : null, pending: profile.pendingVersionId ? await ctx.db.get(profile.pendingVersionId) : null, approved: profile.approvedVersionId ? await ctx.db.get(profile.approvedVersionId) : null, lastReview: profile.lastReviewVersionId ? await ctx.db.get(profile.lastReviewVersionId) : null };
} });

// The applicant explicitly chooses the public fields. Salon location is copied
// only on this command from their own confirmed application, never contacts.
export const saveDraft = mutation({
  args: { name: v.string(), services: v.array(service), specialties: v.array(v.string()), introduction: v.string(), referencePrice, portfolioIds: v.optional(v.array(v.id("portfolioAssets"))), consent: v.boolean(), expectedVersion: v.number(), idempotencyKey: v.string() },
  handler: async (ctx, args) => {
    const owner = await requireMarketplaceIdentity(ctx);
    const hash = await fingerprint(args.portfolioIds === undefined ? [args.name, args.services, args.specialties, args.introduction, args.referencePrice ?? null, args.consent, args.expectedVersion] : [args.name, args.services, args.specialties, args.introduction, args.referencePrice ?? null, args.portfolioIds, args.consent, args.expectedVersion]);
    const previous = await previousOperation(ctx, owner, "profile.save", args.idempotencyKey, hash);
    if (previous !== null) return Number(previous);
    const name = args.name.trim(), introduction = args.introduction.trim();
    if (!args.consent || !name || name.length > 50 || introduction.length > 1000 || args.services.length < 1 || args.services.length > 4 || new Set(args.services).size !== args.services.length || args.specialties.length < 1 || args.specialties.length > stylistSpecialties.length || new Set(args.specialties).size !== args.specialties.length || args.specialties.some(s => !stylistSpecialties.includes(s as typeof stylistSpecialties[number])) || (args.referencePrice && !validPrice(args.referencePrice.minFen, args.referencePrice.maxFen, args.referencePrice.type))) throw new ConvexError("INVALID_PROFILE");
    const application = await ctx.db.query("stylistApplications").withIndex("by_clerk_id", q => q.eq("clerkId", owner)).unique();
    if (!application?.provinceCode || !application.cityCode || !application.districtCode || !application.location || !resolveRegion({ provinceCode: application.provinceCode, cityCode: application.cityCode, districtCode: application.districtCode })) throw new ConvexError("CONFIRMED_SALON_REQUIRED");
    let profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", owner)).unique();
    requireVersion(profile?.version ?? 0, args.expectedVersion);
    if (profile?.status === "suspended") throw new ConvexError("PROFILE_SUSPENDED");
    if (profile?.pendingVersionId) throw new ConvexError("REVIEW_PENDING");
    const previousVersion = profile?.draftVersionId ? await ctx.db.get(profile.draftVersionId) : profile?.approvedVersionId ? await ctx.db.get(profile.approvedVersionId) : null;
    const portfolioIds = args.portfolioIds ?? previousVersion?.portfolioIds ?? [];
    if (portfolioIds.length > 6 || new Set(portfolioIds).size !== portfolioIds.length) throw new ConvexError("INVALID_PROFILE");
    for (const id of portfolioIds) {
      const asset = await ctx.db.get(id);
      if (!asset || asset.owner !== owner || !asset.active || !asset.displayConsentAt || await ctx.db.query("mediaDeletions").withIndex("by_key", q => q.eq("r2Key", asset.r2Key)).unique()) throw new ConvexError("INVALID_PROFILE");
    }
    const now = Date.now(), version = args.expectedVersion + 1;
    if (!profile) {
      const id = await ctx.db.insert("stylistProfiles", { owner, status: "draft", accepting: false, visible: false, version: 0, createdAt: now, updatedAt: now });
      profile = (await ctx.db.get(id))!;
    }
    if (profile.draftVersionId) await ctx.db.delete(profile.draftVersionId);
    const draftVersionId = await ctx.db.insert("stylistProfileVersions", { profileId: profile._id, version, name, salon: { name: application.salon, address: application.address, region: { provinceCode: application.provinceCode, cityCode: application.cityCode, districtCode: application.districtCode }, location: application.location }, services: args.services, specialties: args.specialties, introduction, ...(args.referencePrice ? { referencePrice: args.referencePrice } : {}), portfolioIds, displayConsentAt: now, reviewStatus: "draft", submittedAt: now });
    await ctx.db.patch(profile._id, { draftVersionId, version, updatedAt: now });
    await rememberOperation(ctx, owner, "profile.save", args.idempotencyKey, hash, String(version), now);
    return version;
  },
});

export const submit = mutation({ args: { expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, { expectedVersion, idempotencyKey }) => {
  const owner = await requireMarketplaceIdentity(ctx), profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", owner)).unique();
  const hash = await fingerprint([expectedVersion]);
  const previous = await previousOperation(ctx, owner, "profile.submit", idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  if (!profile) throw new ConvexError("NOT_FOUND");
  requireVersion(profile.version, expectedVersion);
  if (profile.status === "suspended") throw new ConvexError("PROFILE_SUSPENDED");
  if (!profile.draftVersionId || profile.pendingVersionId) throw new ConvexError("NO_DRAFT");
  const now = Date.now();
  await ctx.db.patch(profile.draftVersionId, { reviewStatus: "pending", submittedAt: now });
  await ctx.db.patch(profile._id, { pendingVersionId: profile.draftVersionId, draftVersionId: undefined, status: profile.approvedVersionId ? "approved" : "pending", version: profile.version + 1, updatedAt: now });
  await rememberOperation(ctx, owner, "profile.submit", idempotencyKey, hash, String(profile.version + 1), now);
  return profile.version + 1;
} });

export const setAvailability = mutation({ args: { accepting: v.boolean(), visible: v.boolean(), expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const owner = await requireMarketplaceIdentity(ctx), profile = await ctx.db.query("stylistProfiles").withIndex("by_owner", q => q.eq("owner", owner)).unique();
  const hash = await fingerprint([args.accepting, args.visible, args.expectedVersion]);
  const previous = await previousOperation(ctx, owner, "profile.availability", args.idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  if (!profile) throw new ConvexError("NOT_FOUND");
  requireVersion(profile.version, args.expectedVersion);
  if ((args.accepting || args.visible) && (profile.status !== "approved" || !profile.approvedVersionId)) throw new ConvexError("NOT_APPROVED");
  if (args.accepting && !args.visible) throw new ConvexError("PROFILE_HIDDEN");
  await ctx.db.patch(profile._id, { accepting: args.accepting, visible: args.visible, version: profile.version + 1, updatedAt: Date.now() });
  await rememberOperation(ctx, owner, "profile.availability", args.idempotencyKey, hash, String(profile.version + 1), Date.now());
  return profile.version + 1;
} });

export const pending = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  await requireMarketplaceAdmin(ctx);
  const page = await ctx.db.query("stylistProfileVersions").withIndex("by_review", q => q.eq("reviewStatus", "pending")).paginate(paginationOpts);
  const entries = await Promise.all(page.page.map(async version => ({ version: { ...version, portfolio: (await Promise.all(version.portfolioIds.map(id => ctx.db.get(id)))).filter(a => a?.active).map(a => ({ id: a!._id, kind: a!.kind })) }, profileVersion: (await ctx.db.get(version.profileId))?.version ?? null })));
  return { ...page, page: entries };
} });

export const approved = query({ args: { paginationOpts: paginationOptsValidator }, handler: async (ctx, { paginationOpts }) => {
  await requireMarketplaceAdmin(ctx);
  const page = await ctx.db.query("stylistProfiles").withIndex("by_status", q => q.eq("status", "approved")).paginate(paginationOpts);
  const entries = await Promise.all(page.page.map(async profile => { const version = profile.approvedVersionId ? await ctx.db.get(profile.approvedVersionId) : null; return { version: version ? { ...version, portfolio: (await Promise.all(version.portfolioIds.map(id => ctx.db.get(id)))).filter(a => a?.active && a.owner === profile.owner).map(a => ({ id: a!._id, kind: a!.kind })) } : null, profileVersion: profile.version }; }));
  return { ...page, page: entries.filter(entry => entry.version !== null) };
} });

export const review = mutation({ args: { profileId: v.id("stylistProfiles"), versionId: v.id("stylistProfileVersions"), decision: v.union(v.literal("approved"), v.literal("rejected")), reason: v.string(), expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceAdmin(ctx), profile = await ctx.db.get(args.profileId), version = await ctx.db.get(args.versionId), reason = args.reason.trim();
  const hash = await fingerprint([args.profileId, args.versionId, args.decision, reason, args.expectedVersion]);
  const previous = await previousOperation(ctx, actor, "profile.review", args.idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  if (!reason || reason.length > 200) throw new ConvexError("INVALID_REASON");
  if (!profile || !version || version.profileId !== profile._id || profile.pendingVersionId !== version._id || version.reviewStatus !== "pending") throw new ConvexError("NOT_FOUND");
  requireVersion(profile.version, args.expectedVersion);
  if (profile.status === "suspended") throw new ConvexError("PROFILE_SUSPENDED");
  const now = Date.now(), nextVersion = profile.version + 1;
  await ctx.db.patch(version._id, { reviewStatus: args.decision, reviewReason: reason, reviewedAt: now });
  await ctx.db.patch(profile._id, { pendingVersionId: undefined, lastReviewVersionId: version._id, ...(args.decision === "approved" ? { approvedVersionId: version._id, status: "approved" as const } : { status: profile.approvedVersionId ? "approved" as const : "rejected" as const }), version: nextVersion, updatedAt: now });
  const eventId = await ctx.db.insert("marketplaceEvents", { actor, subjectType: "profile", subjectId: profile._id, type: `profile_${args.decision}`, reason, version: nextVersion, createdAt: now, expiresAt: now + retention });
  if (profile.owner) await ctx.db.insert("notifications", { recipient: profile.owner, eventId, category: "profile_review", subjectType: "profile", subjectId: profile._id, createdAt: now, expiresAt: now + retention });
  await rememberOperation(ctx, actor, "profile.review", args.idempotencyKey, hash, String(nextVersion), now);
  return nextVersion;
} });

export const suspend = mutation({ args: { profileId: v.id("stylistProfiles"), reason: v.string(), expectedVersion: v.number(), idempotencyKey: v.string() }, handler: async (ctx, args) => {
  const actor = await requireMarketplaceAdmin(ctx), profile = await ctx.db.get(args.profileId), reason = args.reason.trim();
  const hash = await fingerprint([args.profileId, reason, args.expectedVersion]);
  const previous = await previousOperation(ctx, actor, "profile.suspend", args.idempotencyKey, hash);
  if (previous !== null) return Number(previous);
  if (!reason || reason.length > 200) throw new ConvexError("INVALID_REASON");
  if (!profile) throw new ConvexError("NOT_FOUND");
  requireVersion(profile.version, args.expectedVersion);
  if (profile.status === "suspended") throw new ConvexError("PROFILE_SUSPENDED");
  const now = Date.now(), version = profile.version + 1;
  if (profile.pendingVersionId) await ctx.db.patch(profile.pendingVersionId, { reviewStatus: "rejected", reviewReason: reason, reviewedAt: now });
  await ctx.db.patch(profile._id, { status: "suspended", accepting: false, visible: false, suspensionReason: reason, ...(profile.pendingVersionId ? { lastReviewVersionId: profile.pendingVersionId, pendingVersionId: undefined } : {}), version, updatedAt: now });
  const eventId = await ctx.db.insert("marketplaceEvents", { actor, subjectType: "profile", subjectId: profile._id, type: "profile_suspended", reason, version, createdAt: now, expiresAt: now + retention });
  if (profile.owner) await ctx.db.insert("notifications", { recipient: profile.owner, eventId, category: "profile_suspended", subjectType: "profile", subjectId: profile._id, createdAt: now, expiresAt: now + retention });
  await rememberOperation(ctx, actor, "profile.suspend", args.idempotencyKey, hash, String(version), now);
  return version;
} });

export const publicProfile = query({ args: { profileId: v.id("stylistProfiles") }, handler: async (ctx, { profileId }) => {
  await requireMarketplaceIdentity(ctx);
  if (!MARKETPLACE_IMPLEMENTATION_READY) return null;
  const profile = await ctx.db.get(profileId);
  if (!profile || profile.status !== "approved" || !profile.visible || !profile.approvedVersionId) return null;
  const version = await ctx.db.get(profile.approvedVersionId);
  if (!version || version.reviewStatus !== "approved") return null;
  const assets = await Promise.all(version.portfolioIds.map(id => ctx.db.get(id)));
  return { name: version.name, salon: version.salon, services: version.services, specialties: version.specialties, introduction: version.introduction, referencePrice: version.referencePrice, portfolio: assets.filter(a => a?.active && a.owner === profile.owner).map(a => ({ id: a!._id, kind: a!.kind })) };
} });
