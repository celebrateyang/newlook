import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { costFields, modelCostArg } from "./modelCost";
import { v } from "convex/values";
import { reserveAnalysis as reserveAnalysisQuota } from "./generationQuota";
import { savedAnalysisSchema, advisorPreferencesSchema, ADVISOR_RULES_VERSION, readAdvisorSnapshot } from "../shared/advisor";

export const source = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", key)).unique();
    if (!user || user.deleting || !upload || upload.userId !== user._id || upload.type !== "original") return null;
    return { id: upload._id, mimeType: upload.mimeType };
  },
});

export const save = mutation({
  args: { key: v.string(), analysisJson: v.string(), preferencesJson: v.string(), locale: v.union(v.literal("en"), v.literal("zh")), model: v.string(), promptVersion: v.string(), durationMs: v.number(), cost: modelCostArg },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", args.key)).unique();
    if (!user || user.deleting || !upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Upload not found");
    if (args.analysisJson.length > 40000 || args.preferencesJson.length > 1000) throw new Error("Invalid assessment");
    const analysis = savedAnalysisSchema.parse(JSON.parse(args.analysisJson));
    const preferences = advisorPreferencesSchema.parse(JSON.parse(args.preferencesJson));
    const now = Date.now();
    const id = await ctx.db.insert("advisorSessions", { userId: user._id, uploadId: upload._id, analysisJson: JSON.stringify(analysis), preferencesJson: JSON.stringify(preferences), locale: args.locale, model: args.model, promptVersion: args.promptVersion, rulesVersion: ADVISOR_RULES_VERSION, createdAt: now });
    await ctx.db.insert("modelUsage", { userId: user._id, provider: "openai", model: args.model, taskType: "hair_analysis", durationMs: args.durationMs, status: "completed", ...costFields(args.cost), createdAt: now });
    return id;
  },
});

export const recordFailure = mutation({
  args: { key: v.string(), model: v.string(), durationMs: v.number(), cost: modelCostArg },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", args.key)).unique();
    if (!user || !upload || upload.userId !== user._id) return;
    await ctx.db.insert("modelUsage", { userId: user._id, provider: "openai", model: args.model, taskType: "hair_analysis", durationMs: args.durationMs, status: "failed", ...costFields(args.cost), createdAt: Date.now() });
  },
});

/** Counts one analysis against the daily limit before the model is called. Failed analyses still count. */
export const reserveAnalysis = mutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", key)).unique();
    if (!user || user.deleting || !upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Upload not found");
    await reserveAnalysisQuota(ctx, user._id);
  },
});

/** The owner's latest saved look report for one original photo. */
export const latestReport = query({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", key)).unique();
    if (!user || user.deleting || !upload || upload.userId !== user._id || upload.type !== "original") return null;
    const sessions = await ctx.db.query("advisorSessions").withIndex("by_upload", q => q.eq("uploadId", upload._id)).order("desc").take(20);
    for (const session of sessions) {
      if (session.userId !== user._id) continue;
      const snapshot = readAdvisorSnapshot(session.analysisJson, session.preferencesJson);
      if (!snapshot?.analysis.look) continue;
      return { consultationId: session._id, locale: session.locale, analysis: snapshot.analysis, preferences: snapshot.preferences };
    }
    return null;
  },
});

/**
 * Which advice set applies to this photo: the owner's choice for it and what the quick check saw.
 * Photos from before the quick check existed keep the account-wide choice that applied to them then.
 */
export function savedDirection(user: Doc<"users">, upload: Doc<"uploads">) {
  return {
    chosen: upload.lookPresentation ?? (upload.directionCheckedAt === undefined ? user.lookPresentation : undefined),
    detected: upload.detectedPresentation,
  };
}

async function ownedOriginal(ctx: MutationCtx, key: string) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthenticated");
  const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
  const upload = await ctx.db.query("uploads").withIndex("by_r2_key", q => q.eq("r2Key", key)).unique();
  if (!user || user.deleting || !upload || upload.userId !== user._id || upload.type !== "original") throw new Error("Upload not found");
  return { user, upload };
}

/** Allows the quick direction check once per photo; later calls get the stored answer. */
export const reserveDirection = mutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const { upload } = await ownedOriginal(ctx, key);
    if (upload.directionCheckedAt !== undefined) return { run: false, direction: upload.detectedPresentation ?? null };
    await ctx.db.patch(upload._id, { directionCheckedAt: Date.now() });
    return { run: true, direction: null };
  },
});

/** Stores the quick check's answer and its cost. Without a direction the check failed. */
export const recordDirection = mutation({
  args: { key: v.string(), direction: v.optional(v.union(v.literal("feminine"), v.literal("masculine"), v.literal("unclear"))), model: v.string(), durationMs: v.number(), cost: modelCostArg },
  handler: async (ctx, args) => {
    const { user, upload } = await ownedOriginal(ctx, args.key);
    if (args.direction) await ctx.db.patch(upload._id, { detectedPresentation: args.direction });
    await ctx.db.insert("modelUsage", { userId: user._id, provider: "openai", model: args.model, taskType: "look_direction", durationMs: args.durationMs, status: args.direction ? "completed" : "failed", ...costFields(args.cost), createdAt: Date.now() });
  },
});

/** Remembers which advice set the owner chose for this photo. Their next photo is judged on its own. */
export const setPresentation = mutation({
  args: { key: v.string(), presentation: v.union(v.literal("feminine"), v.literal("masculine")) },
  handler: async (ctx, { key, presentation }) => {
    const { upload } = await ownedOriginal(ctx, key);
    await ctx.db.patch(upload._id, { lookPresentation: presentation });
  },
});
