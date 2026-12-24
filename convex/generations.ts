import { savedDirection } from "./advisor";
import { mutation, query } from "./_generated/server";
import { costFields, modelCostArg } from "./modelCost";
import { v } from "convex/values";
import { catalogDocument, hairstyleCatalog } from "./hairstyleCatalog";
import { emptyCredits, readCredits, refundReservation, reserveGeneration, settleReservation } from "./generationQuota";
import { paginationOptsValidator } from "convex/server";
import { queueMediaDeletion } from "./privacy";
import { removeRequestMedia } from "./marketplaceMediaHelpers";
import { frontResult, generationSubject } from "./generationSubject";
import { makeupLook } from "../shared/look";

async function requireIdentity(ctx: { auth: { getUserIdentity(): Promise<{ subject: string } | null> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthenticated");
  return identity;
}

export const start = mutation({
  args: { uploadKey: v.string(), styleSlug: v.string(), provider: v.string(), model: v.string(), promptVersion: v.string(), advisorSessionId: v.optional(v.id("advisorSessions")) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (!user) throw new Error("User profile not found");
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", (q) => q.eq("r2Key", args.uploadKey)).unique();
    if (!upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Upload not found");
    if (args.advisorSessionId) {
      const assessment = await ctx.db.get(args.advisorSessionId);
      if (!assessment || assessment.userId !== user._id || assessment.uploadId !== upload._id) throw new Error("Assessment not found");
    }
    const style = hairstyleCatalog[args.styleSlug as keyof typeof hairstyleCatalog];
    if (!style) throw new Error("Unsupported hairstyle");
    let hairstyle = await ctx.db.query("hairstyles").withIndex("by_slug", (q) => q.eq("slug", args.styleSlug)).unique();
    if (!hairstyle) {
      const hairstyleId = await ctx.db.insert("hairstyles", { ...catalogDocument(args.styleSlug as keyof typeof hairstyleCatalog), createdAt: Date.now() });
      hairstyle = await ctx.db.get(hairstyleId);
    } else {
      await ctx.db.patch(hairstyle._id, { ...catalogDocument(args.styleSlug as keyof typeof hairstyleCatalog), updatedAt: Date.now() });
      hairstyle = await ctx.db.get(hairstyle._id);
    }
    if (!hairstyle) throw new Error("Could not create hairstyle");
    const creditEntryId = await reserveGeneration(ctx, user._id);
    const generationId = await ctx.db.insert("generations", {
      userId: user._id, uploadId: upload._id, hairstyleId: hairstyle._id, advisorSessionId: args.advisorSessionId, provider: args.provider,
      model: args.model, promptVersion: args.promptVersion, status: "processing", creditsUsed: 1, creditEntryId, createdAt: Date.now(),
    });
    await ctx.db.patch(creditEntryId, { relatedGenerationId: generationId });
    return generationId;
  },
});

export const startReference = mutation({
  args: { uploadKey: v.string(), referenceUploadKey: v.string(), provider: v.string(), model: v.string(), promptVersion: v.string() },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (!user) throw new Error("User profile not found");
    const [upload, referenceUpload] = await Promise.all([
      ctx.db.query("uploads").withIndex("by_r2_key", (q) => q.eq("r2Key", args.uploadKey)).unique(),
      ctx.db.query("uploads").withIndex("by_r2_key", (q) => q.eq("r2Key", args.referenceUploadKey)).unique(),
    ]);
    if (!upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Source upload not found");
    if (!referenceUpload || referenceUpload.userId !== user._id || referenceUpload.type !== "reference") throw new Error("Reference upload not found");

    let hairstyle = await ctx.db.query("hairstyles").withIndex("by_slug", (q) => q.eq("slug", "reference-transfer")).unique();
    if (!hairstyle) {
      const hairstyleId = await ctx.db.insert("hairstyles", {
        slug: "reference-transfer", nameEn: "Reference Hairstyle", nameZh: "参考发型", gender: "unisex", category: "reference",
        length: "custom", texture: [], maintenanceLevel: "medium", requiresPerm: false, requiresColor: false,
        minHairLength: "custom", recommendedFaceShapes: [], notRecommendedFaceShapes: [], recommendedDensity: [],
        recommendedTexture: [], referenceImages: [], promptTemplate: "reference-transfer", active: true, createdAt: Date.now(),
      });
      hairstyle = await ctx.db.get(hairstyleId);
    }
    if (!hairstyle) throw new Error("Could not create reference hairstyle");
    const creditEntryId = await reserveGeneration(ctx, user._id);
    const generationId = await ctx.db.insert("generations", {
      userId: user._id, uploadId: upload._id, hairstyleId: hairstyle._id, referenceUploadId: referenceUpload._id,
      provider: args.provider, model: args.model, promptVersion: args.promptVersion, status: "processing", creditsUsed: 1, creditEntryId,
      createdAt: Date.now(),
    });
    await ctx.db.patch(creditEntryId, { relatedGenerationId: generationId });
    return generationId;
  },
});

export const startMakeup = mutation({
  args: { uploadKey: v.string(), lookSlug: v.string(), provider: v.string(), model: v.string(), promptVersion: v.string(), advisorSessionId: v.optional(v.id("advisorSessions")) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (!user) throw new Error("User profile not found");
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", (q) => q.eq("r2Key", args.uploadKey)).unique();
    if (!upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Upload not found");
    if (args.advisorSessionId) {
      const assessment = await ctx.db.get(args.advisorSessionId);
      if (!assessment || assessment.userId !== user._id || assessment.uploadId !== upload._id) throw new Error("Assessment not found");
    }
    if (!makeupLook(args.lookSlug)) throw new Error("Unsupported makeup look");
    const creditEntryId = await reserveGeneration(ctx, user._id);
    const generationId = await ctx.db.insert("generations", {
      userId: user._id, uploadId: upload._id, kind: "makeup", makeupLookSlug: args.lookSlug, advisorSessionId: args.advisorSessionId, provider: args.provider,
      model: args.model, promptVersion: args.promptVersion, status: "processing", creditsUsed: 1, creditEntryId, createdAt: Date.now(),
    });
    await ctx.db.patch(creditEntryId, { relatedGenerationId: generationId });
    return generationId;
  },
});

/**
 * Starts a combination: the makeup look applied on top of one of the user's finished hairstyle results.
 * Returns the hairstyle image the route must edit, so the browser never chooses the source image.
 */
export const startCombo = mutation({
  args: { hairGenerationId: v.id("generations"), lookSlug: v.string(), provider: v.string(), model: v.string(), promptVersion: v.string(), advisorSessionId: v.optional(v.id("advisorSessions")) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (!user) throw new Error("User profile not found");
    const base = await ctx.db.get(args.hairGenerationId);
    if (!base || base.userId !== user._id || base.status !== "completed" || (base.kind ?? "hair") !== "hair" || !base.hairstyleId) throw new Error("Hairstyle result not found");
    const upload = await ctx.db.get(base.uploadId);
    if (!upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Hairstyle result not found");
    const result = frontResult(await ctx.db.query("generationResults").withIndex("by_generation", (q) => q.eq("generationId", base._id)).collect());
    if (!result || !result.r2Key.startsWith(`generations/user_${user.clerkId}/gen_${base._id}_`)) throw new Error("Hairstyle result not found");
    if (args.advisorSessionId) {
      const assessment = await ctx.db.get(args.advisorSessionId);
      if (!assessment || assessment.userId !== user._id || assessment.uploadId !== upload._id) throw new Error("Assessment not found");
    }
    if (!makeupLook(args.lookSlug)) throw new Error("Unsupported makeup look");
    const creditEntryId = await reserveGeneration(ctx, user._id);
    const generationId = await ctx.db.insert("generations", {
      userId: user._id, uploadId: upload._id, kind: "combo", hairstyleId: base.hairstyleId, makeupLookSlug: args.lookSlug, baseGenerationId: base._id,
      advisorSessionId: args.advisorSessionId, provider: args.provider, model: args.model, promptVersion: args.promptVersion,
      status: "processing", creditsUsed: 1, creditEntryId, createdAt: Date.now(),
    });
    await ctx.db.patch(creditEntryId, { relatedGenerationId: generationId });
    return { generationId, sourceKey: result.r2Key };
  },
});

export const complete = mutation({
  args: { generationId: v.id("generations"), r2Keys: v.array(v.string()), view: v.optional(v.union(v.literal("front"), v.literal("side"))), durationMs: v.number(), providerRequestId: v.optional(v.string()), cost: modelCostArg, taskType: v.optional(v.union(v.literal("hair_try_on"), v.literal("reference_transfer"), v.literal("makeup_try_on"), v.literal("combo_try_on"))) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const generation = await ctx.db.get(args.generationId);
    if (!generation) throw new Error("Generation not found");
    const user = await ctx.db.get(generation.userId);
    if (!user || user.clerkId !== identity.subject) throw new Error("Generation ownership check failed");
    if (generation.status !== "processing" || !args.r2Keys.length || args.r2Keys.length > 4 || args.r2Keys.some(key => !key.startsWith(`generations/user_${user.clerkId}/gen_${generation._id}_`))) throw new Error("Invalid generation completion");
    const createdAt = Date.now();
    for (const r2Key of args.r2Keys) await ctx.db.insert("generationResults", { generationId: args.generationId, r2Key, view: args.view ?? "front", selected: false, createdAt });
    await ctx.db.insert("modelUsage", {
      userId: generation.userId, generationId: args.generationId, provider: generation.provider, model: generation.model,
      taskType: args.taskType ?? "hair_try_on", durationMs: args.durationMs, status: "completed", providerRequestId: args.providerRequestId, ...costFields(args.cost), createdAt,
    });
    if (generation.creditEntryId) await settleReservation(ctx, generation.creditEntryId, user._id);
    await ctx.db.patch(args.generationId, { status: "completed", generationTimeMs: args.durationMs, updatedAt: createdAt });
  },
});

export const appendSideResult = mutation({
  args: { generationId: v.id("generations"), uploadKey: v.string(), r2Key: v.string(), creditEntryId: v.id("creditTransactions"), durationMs: v.number(), providerRequestId: v.optional(v.string()), cost: modelCostArg },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const generation = await ctx.db.get(args.generationId);
    if (!generation) throw new Error("Generation not found");
    const user = await ctx.db.get(generation.userId);
    if (!user || user.clerkId !== identity.subject) throw new Error("Generation ownership check failed");
    if (generation.status !== "completed" || !args.r2Key.startsWith(`generations/user_${user.clerkId}/gen_${generation._id}_side_`)) throw new Error("Invalid side result");
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", (q) => q.eq("r2Key", args.uploadKey)).unique();
    if (!upload || upload.userId !== user._id || upload.type !== "side") throw new Error("Side upload not found");
    const reservation = await ctx.db.get(args.creditEntryId);
    if (!reservation || reservation.relatedGenerationId !== generation._id) throw new Error("Credit reservation not found");
    await settleReservation(ctx, args.creditEntryId, user._id);
    const existing = await ctx.db.query("generationResults").withIndex("by_generation", (q) => q.eq("generationId", args.generationId)).collect();
    for (const result of existing.filter((item) => item.view === "side")) {
      for (const media of await ctx.db.query("requestMedia").withIndex("by_result", q => q.eq("resultId", result._id)).collect()) await removeRequestMedia(ctx, media._id);
      for (const share of await ctx.db.query("resultShares").withIndex("by_result", q => q.eq("generationResultId", result._id)).collect()) await ctx.db.patch(share._id, { active: false, updatedAt: Date.now() });
      for (const poll of await ctx.db.query("hairstylePolls").withIndex("by_user", q => q.eq("userId", user._id)).collect()) if (poll.resultIds.includes(result._id)) await ctx.db.patch(poll._id, { active: false, updatedAt: Date.now() });
      await queueMediaDeletion(ctx, user.clerkId, result.r2Key, "superseded_side");
      for (const review of await ctx.db.query("previewReviews").withIndex("by_result", q => q.eq("resultId", result._id)).collect()) await ctx.db.delete(review._id);
      await ctx.db.delete(result._id);
    }
    const createdAt = Date.now();
    const resultId = await ctx.db.insert("generationResults", { generationId: args.generationId, r2Key: args.r2Key, sideUploadId: upload._id, view: "side", selected: false, createdAt });
    await ctx.db.insert("modelUsage", {
      userId: generation.userId, generationId: args.generationId, provider: generation.provider, model: generation.model,
      taskType: "hair_try_on_side", durationMs: args.durationMs, status: "completed", providerRequestId: args.providerRequestId, ...costFields(args.cost), createdAt,
    });
    return resultId;
  },
});

export const quotaMine = query({
  args: {},
  handler: async ctx => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (!user) return emptyCredits();
    return readCredits(ctx, user._id);
  },
});

export const startSide = mutation({
  args: { generationId: v.id("generations"), uploadKey: v.string() },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const generation = await ctx.db.get(args.generationId);
    const user = generation ? await ctx.db.get(generation.userId) : null;
    if (!generation || !user || user.clerkId !== identity.subject || generation.status !== "completed") throw new Error("Result not found");
    if ((generation.kind ?? "hair") !== "hair") throw new Error("Side views are only available for hairstyles");
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", args.uploadKey)).unique();
    if (!upload || upload.userId !== user._id || upload.type !== "side") throw new Error("Side upload not found");
    const creditEntryId = await reserveGeneration(ctx, user._id);
    await ctx.db.patch(creditEntryId, { relatedGenerationId: generation._id });
    return creditEntryId;
  },
});

/** Returns the credit of a side generation that failed before its result was saved. */
export const refundSide = mutation({
  args: { creditEntryId: v.id("creditTransactions") },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (!user) return false;
    return await refundReservation(ctx, args.creditEntryId, user._id);
  },
});

export const getMine = query({
  args: { generationId: v.id("generations") },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const generation = await ctx.db.get(args.generationId);
    if (!generation) return null;
    const user = await ctx.db.get(generation.userId);
    if (!user || user.clerkId !== identity.subject) return null;
    const subject = await generationSubject(ctx, generation);
    const hairstyle = subject.hairstyle;
    const upload = await ctx.db.get(generation.uploadId);
    if ((subject.kind !== "makeup" && !hairstyle) || (subject.kind !== "hair" && !subject.makeupLookSlug) || !upload || upload.userId !== user._id) return null;
    const [results, referenceUpload] = await Promise.all([
      ctx.db.query("generationResults").withIndex("by_generation", (q) => q.eq("generationId", args.generationId)).collect(),
      generation.referenceUploadId ? ctx.db.get(generation.referenceUploadId) : Promise.resolve(null),
    ]);
    if (referenceUpload && referenceUpload.userId !== user._id) return null;
    const assessment = generation.advisorSessionId ? await ctx.db.get(generation.advisorSessionId) : null;
    const sideSources = (await Promise.all(results.map(async result => {
      const source = result.sideUploadId ? await ctx.db.get(result.sideUploadId) : null;
      return source?.userId === user._id && source.type === "side" ? { resultId: result._id, r2Key: source.r2Key } : null;
    }))).filter((source): source is { resultId: typeof results[number]["_id"]; r2Key: string } => source !== null);
    return { generation, subject, hairstyle, upload, referenceUpload, results, sideSources, assessment: assessment?.userId === user._id && assessment.uploadId === upload._id ? assessment : null };
  },
});

export const latestMine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (!user) return null;

    const latestGeneration = await ctx.db
      .query("generations")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .filter((q) => q.eq(q.field("status"), "completed"))
      .first();

    if (latestGeneration) {
      const [upload, subject, results] = await Promise.all([
        ctx.db.get(latestGeneration.uploadId),
        generationSubject(ctx, latestGeneration),
        ctx.db.query("generationResults").withIndex("by_generation", (q) => q.eq("generationId", latestGeneration._id)).collect(),
      ]);
      const result = frontResult(results);
      if (upload?.userId === user._id && upload.type === "original") {
        return { generation: latestGeneration, upload, direction: savedDirection(user, upload), hairstyle: subject.hairstyle, subject, result };
      }
    }

    const upload = await ctx.db
      .query("uploads")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .filter((q) => q.eq(q.field("type"), "original"))
      .first();
    return upload ? { upload, direction: savedDirection(user, upload) } : null;
  },
});

const BOARD_LIMIT = 12;

/**
 * The try-on board for one selfie: finished hairstyle, makeup and combination results, newest first,
 * at most 12 of each, with one front image per generation.
 */
export const boardMine = query({
  args: { uploadKey: v.string() },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (!user) return [];
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", (q) => q.eq("r2Key", args.uploadKey)).unique();
    if (!upload || upload.userId !== user._id || upload.type !== "original") return [];
    const generations = await ctx.db.query("generations").withIndex("by_upload", (q) => q.eq("uploadId", upload._id)).order("desc").filter((q) => q.eq(q.field("status"), "completed")).take(120);
    const counts = { hair: 0, makeup: 0, combo: 0 };
    const items = [];
    for (const generation of generations) {
      if (generation.userId !== user._id) continue;
      const kind = generation.kind ?? "hair";
      if (counts[kind] >= BOARD_LIMIT) continue;
      const subject = await generationSubject(ctx, generation);
      if (kind !== "makeup" && !subject.hairstyle) continue;
      const result = frontResult(await ctx.db.query("generationResults").withIndex("by_generation", (q) => q.eq("generationId", generation._id)).collect());
      if (!result || !result.r2Key.startsWith(`generations/user_${user.clerkId}/gen_${generation._id}_`)) continue;
      counts[kind] += 1;
      items.push({
        generationId: generation._id, kind, r2Key: result.r2Key, name: subject.name, nameZh: subject.nameZh,
        styleSlug: subject.hairstyle?.slug, makeupLookSlug: subject.makeupLookSlug, baseGenerationId: generation.baseGenerationId, createdAt: generation.createdAt,
      });
    }
    return items;
  },
});

export const historyMine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const page = await ctx.db.query("generations").withIndex("by_user", q => q.eq("userId", user._id)).order("desc").filter(q => q.eq(q.field("status"), "completed")).paginate(args.paginationOpts);
    const entries = await Promise.all(page.page.map(async generation => {
      const subject = await generationSubject(ctx, generation);
      const results = await ctx.db.query("generationResults").withIndex("by_generation", q => q.eq("generationId", generation._id)).collect();
      return results.filter(result => result.r2Key.startsWith(`generations/user_${user.clerkId}/gen_${generation._id}_`)).map(result => ({ resultId: result._id, generationId: generation._id, r2Key: result.r2Key, name: subject.name, nameZh: subject.nameZh, kind: subject.kind, view: result.view ?? "front", createdAt: result.createdAt }));
    }));
    return { ...page, page: entries.flat() };
  },
});

export const fail = mutation({
  args: { generationId: v.id("generations"), durationMs: v.number(), errorCode: v.string(), cost: modelCostArg, taskType: v.optional(v.union(v.literal("hair_try_on"), v.literal("reference_transfer"), v.literal("makeup_try_on"), v.literal("combo_try_on"))) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const generation = await ctx.db.get(args.generationId);
    if (!generation) return;
    const user = await ctx.db.get(generation.userId);
    if (!user || user.clerkId !== identity.subject) throw new Error("Generation ownership check failed");
    if (generation.status !== "processing" && generation.status !== "queued") return;
    const now = Date.now();
    await ctx.db.insert("modelUsage", {
      userId: generation.userId, generationId: args.generationId, provider: generation.provider, model: generation.model,
      taskType: args.taskType ?? "hair_try_on", durationMs: args.durationMs, status: "failed", ...costFields(args.cost), createdAt: now,
    });
    await ctx.db.patch(args.generationId, { status: "failed", generationTimeMs: args.durationMs, errorCode: args.errorCode, updatedAt: now });
    if (generation.creditEntryId) await refundReservation(ctx, generation.creditEntryId, user._id);
  },
});
