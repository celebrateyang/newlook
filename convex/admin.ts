import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { requireMarketplaceAdmin } from "./marketplaceFoundation";
import { generationSubject } from "./generationSubject";
import { grantGiftCredits } from "./generationQuota";
import { MAX_MANUAL_GRANT } from "../shared/credits";
import { sumMoney } from "../shared/credits";

// Operator dashboard. Every public function requires the same admin account as the stylist review page
// (MARKETPLACE_ADMIN_CLERK_IDS). The totals scan whole tables, which is fine at the current
// volume; move them to a daily rollup once a table passes tens of thousands of rows.

const DAY = 86_400_000;
const BEIJING_OFFSET = 8 * 3_600_000;
/** Calls made before costs were recorded (2026-12-20), or with an unpriced model, fall back to US$0.058 per image (see docs/payments-v1-design.md). */
export const ESTIMATED_IMAGE_COST_USD = 0.058;
export const IMAGE_TASKS = ["hair_try_on", "reference_transfer", "makeup_try_on", "combo_try_on", "hair_try_on_side"] as const;

export function beijingDayStart(time: number) {
  return Math.floor((time + BEIJING_OFFSET) / DAY) * DAY - BEIJING_OFFSET;
}

const range = v.union(v.literal("today"), v.literal("7d"), v.literal("30d"));
type Range = "today" | "7d" | "30d";
export function rangeStart(value: Range, now: number) {
  const days = value === "today" ? 1 : value === "7d" ? 7 : 30;
  return beijingDayStart(now) - (days - 1) * DAY;
}

/** Whether a usage row carries the cost priced from the provider's own token counts. */
export function costRecorded(row: Pick<Doc<"modelUsage">, "estimatedCostUsd">) {
  return row.estimatedCostUsd !== undefined;
}

export function usageCost(row: Pick<Doc<"modelUsage">, "estimatedCostUsd" | "taskType" | "status">) {
  if (row.estimatedCostUsd !== undefined) return row.estimatedCostUsd;
  return row.status === "completed" && (IMAGE_TASKS as readonly string[]).includes(row.taskType) ? ESTIMATED_IMAGE_COST_USD : 0;
}

/** What a generation was, in dashboard terms. */
function generationType(generation: Doc<"generations">) {
  if (generation.kind === "makeup") return "makeup";
  if (generation.kind === "combo") return "combo";
  return generation.referenceUploadId ? "reference" : "hair";
}

function percentile(values: number[], p: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
}

function readAnalysis(json: string) {
  try {
    const data = JSON.parse(json) as { faceShape?: string; recommendations?: { styleSlug?: string }[]; look?: { presentation?: string; color?: { season?: string; seasonConfidence?: string }; makeup?: { recommendations?: { lookSlug?: string }[] } } };
    return {
      faceShape: data.faceShape,
      season: data.look?.color?.season,
      seasonConfidence: data.look?.color?.seasonConfidence,
      presentation: data.look?.presentation,
      makeupSlugs: (data.look?.makeup?.recommendations ?? []).map((item) => item.lookSlug).filter((slug): slug is string => Boolean(slug)),
      hairSlugs: (data.recommendations ?? []).map((item) => item.styleSlug).filter((slug): slug is string => Boolean(slug)),
    };
  } catch {
    return null;
  }
}

async function everything(ctx: QueryCtx) {
  const [users, uploads, sessions, generations, orders, usage] = await Promise.all([
    ctx.db.query("users").collect(),
    ctx.db.query("uploads").collect(),
    ctx.db.query("advisorSessions").collect(),
    ctx.db.query("generations").collect(),
    ctx.db.query("orders").collect(),
    ctx.db.query("modelUsage").collect(),
  ]);
  return { users, uploads, sessions, generations, orders, usage };
}

export const isAdmin = query({
  args: {},
  handler: async (ctx) => {
    try { await requireMarketplaceAdmin(ctx); return true; } catch { return false; }
  },
});

export const overview = query({
  args: { range },
  handler: async (ctx, args) => {
    await requireMarketplaceAdmin(ctx);
    const now = Date.now(), since = rangeStart(args.range, now);
    const { users, uploads, sessions, generations, orders, usage } = await everything(ctx);
    const inRange = (time: number | undefined) => time !== undefined && time >= since;
    const paid = orders.filter((order) => order.status === "paid");
    const completed = generations.filter((generation) => generation.status === "completed");
    const finished = generations.filter((generation) => inRange(generation.createdAt) && (generation.status === "completed" || generation.status === "failed"));
    const sideViews = usage.filter((row) => row.taskType === "hair_try_on_side" && row.status === "completed" && inRange(row.createdAt)).length;
    const previews = { hair: 0, reference: 0, makeup: 0, combo: 0, side: sideViews };
    for (const generation of completed) if (inRange(generation.createdAt)) previews[generationType(generation)] += 1;
    const rangeUsage = usage.filter((row) => inRange(row.createdAt));

    // Funnel: of the people who signed up in this range, how far each one has got so far.
    const cohort = new Set(users.filter((user) => inRange(user.createdAt)).map((user) => user._id));
    const reached = (ids: Iterable<Id<"users">>) => { const set = new Set(ids); return [...cohort].filter((id) => set.has(id)).length; };
    const funnel = [
      { step: "signup", users: cohort.size },
      { step: "upload", users: reached(uploads.filter((upload) => upload.type === "original").map((upload) => upload.userId)) },
      { step: "report", users: reached(sessions.map((session) => session.userId)) },
      { step: "preview", users: reached(completed.map((generation) => generation.userId)) },
      { step: "combo", users: reached(completed.filter((generation) => generation.kind === "combo").map((generation) => generation.userId)) },
      { step: "paid", users: reached(paid.flatMap((order) => order.userId ? [order.userId] : [])) },
    ];

    const days = Math.round((beijingDayStart(now) - since) / DAY) + 1;
    const daily = Array.from({ length: days }, (_, index) => ({ dayStart: since + index * DAY, signups: 0, previews: 0, revenue: sumMoney([]) }));
    const bucket = (time: number) => daily[Math.floor((beijingDayStart(time) - since) / DAY)];
    for (const user of users) if (inRange(user.createdAt)) bucket(user.createdAt).signups += 1;
    for (const generation of completed) if (inRange(generation.createdAt)) bucket(generation.createdAt).previews += 1;
    for (const order of paid) if (inRange(order.paidAt)) {
      const day = bucket(order.paidAt!);
      day.revenue = sumMoney([{ amount: day.revenue.CNY, currency: "CNY" }, { amount: day.revenue.USD, currency: "USD" }, order]);
    }

    return {
      since,
      totals: {
        signups: cohort.size,
        uploads: uploads.filter((upload) => upload.type === "original" && inRange(upload.createdAt)).length,
        reports: sessions.filter((session) => inRange(session.createdAt)).length,
        previews,
        paidOrders: paid.filter((order) => inRange(order.paidAt)).length,
        revenue: sumMoney(paid.filter((order) => inRange(order.paidAt))),
        aiCostUsd: rangeUsage.reduce((sum, row) => sum + usageCost(row), 0),
        aiCalls: rangeUsage.length,
        aiCallsWithRecordedCost: rangeUsage.filter(costRecorded).length,
        failed: finished.filter((generation) => generation.status === "failed").length,
        finished: finished.length,
      },
      allTime: { users: users.length, payingUsers: new Set(paid.map((order) => order.userId)).size, revenue: sumMoney(paid) },
      funnel,
      daily,
    };
  },
});

export const users = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireMarketplaceAdmin(ctx);
    const page = await ctx.db.query("users").order("desc").paginate(args.paginationOpts);
    const rows = await Promise.all(page.page.map(async (user) => {
      const [acquisition, sessions, generations, balance, orders] = await Promise.all([
        ctx.db.query("userAcquisitions").withIndex("by_clerk_id", (q) => q.eq("clerkId", user.clerkId)).unique(),
        ctx.db.query("advisorSessions").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
        ctx.db.query("generations").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
        ctx.db.query("creditBalances").withIndex("by_user", (q) => q.eq("userId", user._id)).unique(),
        ctx.db.query("orders").withIndex("by_user", (q) => q.eq("userId", user._id)).collect(),
      ]);
      const lastActive = Math.max(user.createdAt, ...sessions.map((session) => session.createdAt), ...generations.map((generation) => generation.createdAt));
      return {
        userId: user._id, clerkId: user.clerkId, createdAt: user.createdAt, lastActive, deleting: Boolean(user.deleting), presentation: user.lookPresentation,
        source: acquisition?.utmSource ?? acquisition?.referrerHost,
        reports: sessions.length,
        previews: generations.filter((generation) => generation.status === "completed").length,
        gift: balance?.gift ?? 0, paid: balance?.paid ?? 0,
        spent: sumMoney(orders.filter((order) => order.status === "paid")),
      };
    }));
    return { ...page, page: rows };
  },
});

export const user = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    await requireMarketplaceAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) return null;
    const [acquisition, uploads, sessions, generations, balance, orders, ledger, polls, shares] = await Promise.all([
      ctx.db.query("userAcquisitions").withIndex("by_clerk_id", (q) => q.eq("clerkId", user.clerkId)).unique(),
      ctx.db.query("uploads").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").collect(),
      ctx.db.query("advisorSessions").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").collect(),
      ctx.db.query("generations").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").collect(),
      ctx.db.query("creditBalances").withIndex("by_user", (q) => q.eq("userId", userId)).unique(),
      ctx.db.query("orders").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").collect(),
      ctx.db.query("creditTransactions").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc").take(100),
      ctx.db.query("hairstylePolls").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
      ctx.db.query("resultShares").withIndex("by_user", (q) => q.eq("userId", userId)).collect(),
    ]);
    const generationRows = await Promise.all(generations.map(async (generation) => {
      const subject = await generationSubject(ctx, generation);
      const results = await ctx.db.query("generationResults").withIndex("by_generation", (q) => q.eq("generationId", generation._id)).collect();
      const reviews = await Promise.all(results.map((result) => ctx.db.query("previewReviews").withIndex("by_result", (q) => q.eq("resultId", result._id)).first()));
      return {
        generationId: generation._id, type: generationType(generation), name: subject.name, nameZh: subject.nameZh, status: generation.status,
        errorCode: generation.errorCode, durationMs: generation.generationTimeMs, createdAt: generation.createdAt, uploadId: generation.uploadId,
        referenceUploadId: generation.referenceUploadId, baseGenerationId: generation.baseGenerationId, model: generation.model, promptVersion: generation.promptVersion,
        results: results.map((result, index) => ({ resultId: result._id, r2Key: result.r2Key, view: result.view ?? "front", selected: result.selected, verdict: reviews[index]?.verdict })),
      };
    }));
    return {
      user: { userId: user._id, clerkId: user.clerkId, createdAt: user.createdAt, locale: user.locale, presentation: user.lookPresentation, deleting: Boolean(user.deleting) },
      acquisition: acquisition && { source: acquisition.utmSource, medium: acquisition.utmMedium, campaign: acquisition.utmCampaign, referrerHost: acquisition.referrerHost, landingPath: acquisition.landingPath },
      balance: { gift: balance?.gift ?? 0, paid: balance?.paid ?? 0, paidExpiresAt: balance?.paidExpiresAt },
      uploads: uploads.map((upload) => ({ uploadId: upload._id, type: upload.type, r2Key: upload.r2Key, createdAt: upload.createdAt })),
      reports: sessions.map((session) => ({ sessionId: session._id, uploadId: session.uploadId, createdAt: session.createdAt, locale: session.locale, model: session.model, summary: readAnalysis(session.analysisJson) })),
      generations: generationRows,
      orders: orders.map((order) => ({ outTradeNo: order.outTradeNo, productId: order.productId, amount: order.amount, currency: order.currency, credits: order.credits, status: order.status, paidAt: order.paidAt, createdAt: order.createdAt, mismatch: order.mismatch })),
      ledger: ledger.map((entry) => ({ bucket: entry.bucket, amount: entry.amount, reason: entry.reason, createdAt: entry.createdAt, refundedAt: entry.refundedAt })),
      sharing: { polls: polls.length, pollRatings: polls.reduce((sum, poll) => sum + Math.max(0, ...poll.counts), 0), shares: shares.length, shareRatings: shares.reduce((sum, share) => sum + share.ratingCount, 0) },
    };
  },
});

export const orders = query({
  args: {},
  handler: async (ctx) => {
    await requireMarketplaceAdmin(ctx);
    const all = await ctx.db.query("orders").order("desc").collect();
    const now = Date.now();
    const paid = all.filter((order) => order.status === "paid");
    const perUser = new Map<string, number>();
    for (const order of paid) if (order.userId) perUser.set(order.userId, (perUser.get(order.userId) ?? 0) + 1);
    const products = new Map<string, { productId: string; currency: string; orders: number; revenue: number }>();
    for (const order of paid) {
      const row = products.get(order.productId) ?? { productId: order.productId, currency: order.currency, orders: 0, revenue: 0 };
      row.orders += 1; row.revenue += order.amount; products.set(order.productId, row);
    }
    const average = (currency: "CNY" | "USD") => {
      const matching = paid.filter((order) => order.currency === currency);
      return matching.length ? Math.round(sumMoney(matching)[currency] / matching.length) : 0;
    };
    return {
      summary: {
        revenue: sumMoney(paid), paidOrders: paid.length, payingUsers: perUser.size,
        repeatUsers: [...perUser.values()].filter((count) => count > 1).length,
        averageOrder: { CNY: average("CNY"), USD: average("USD") },
        products: [...products.values()],
      },
      orders: all.slice(0, 200).map((order) => ({
        outTradeNo: order.outTradeNo, providerTransactionId: order.providerTransactionId, productId: order.productId, amount: order.amount, currency: order.currency, credits: order.credits,
        status: order.status === "paid" ? "paid" as const : order.expiresAt < now ? "expired" as const : "pending" as const,
        paidAt: order.paidAt, createdAt: order.createdAt, userId: order.userId, mismatch: order.mismatch,
      })),
    };
  },
});

export const generationStats = query({
  args: { range },
  handler: async (ctx, args) => {
    await requireMarketplaceAdmin(ctx);
    const since = rangeStart(args.range, Date.now());
    const usage = (await ctx.db.query("modelUsage").collect()).filter((row) => row.createdAt >= since);
    const tasks = new Map<string, { taskType: string; completed: number; failed: number; durations: number[]; costUsd: number; recorded: number }>();
    const models = new Map<string, { model: string; calls: number; costUsd: number }>();
    for (const row of usage) {
      const task = tasks.get(row.taskType) ?? { taskType: row.taskType, completed: 0, failed: 0, durations: [], costUsd: 0, recorded: 0 };
      if (costRecorded(row)) task.recorded += 1;
      if (row.status === "completed") { task.completed += 1; task.durations.push(row.durationMs); } else task.failed += 1;
      task.costUsd += usageCost(row); tasks.set(row.taskType, task);
      const model = models.get(row.model) ?? { model: row.model, calls: 0, costUsd: 0 };
      model.calls += 1; model.costUsd += usageCost(row); models.set(row.model, model);
    }
    const failures = (await ctx.db.query("generations").withIndex("by_status", (q) => q.eq("status", "failed")).order("desc").take(200)).filter((generation) => generation.createdAt >= since).slice(0, 30);
    const failureRows = await Promise.all(failures.map(async (generation) => {
      const subject = await generationSubject(ctx, generation);
      return { generationId: generation._id, userId: generation.userId, type: generationType(generation), nameZh: subject.nameZh, name: subject.name, errorCode: generation.errorCode, durationMs: generation.generationTimeMs, createdAt: generation.createdAt };
    }));
    // Users' own verdicts on their previews, by preview type and by style.
    const reviews = (await ctx.db.query("previewReviews").collect()).filter((review) => review.createdAt >= since);
    const verdicts = new Map<string, { type: string; usable: number; face_changed: number; hair_unrealistic: number }>();
    const styles = new Map<string, { nameZh: string; name: string; type: string; usable: number; problems: number }>();
    for (const review of reviews) {
      const result = await ctx.db.get(review.resultId);
      const generation = result && await ctx.db.get(result.generationId);
      if (!generation) continue;
      const type = generationType(generation), subject = await generationSubject(ctx, generation);
      const row = verdicts.get(type) ?? { type, usable: 0, face_changed: 0, hair_unrealistic: 0 };
      row[review.verdict] += 1; verdicts.set(type, row);
      const style = styles.get(subject.name) ?? { nameZh: subject.nameZh, name: subject.name, type, usable: 0, problems: 0 };
      if (review.verdict === "usable") style.usable += 1; else style.problems += 1;
      styles.set(subject.name, style);
    }
    return {
      tasks: [...tasks.values()].map(({ durations, ...task }) => ({ ...task, averageMs: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null, p90Ms: percentile(durations, 0.9) })),
      models: [...models.values()],
      failures: failureRows,
      verdicts: [...verdicts.values()],
      worstStyles: [...styles.values()].filter((style) => style.problems > 0).sort((a, b) => b.problems - a.problems || a.usable - b.usable).slice(0, 10),
    };
  },
});

async function giveCredits(ctx: MutationCtx, user: Doc<"users"> | null, credits: number, reference: string) {
  if (!Number.isInteger(credits) || credits < 1 || credits > MAX_MANUAL_GRANT) throw new Error(`Credits must be a whole number from 1 to ${MAX_MANUAL_GRANT}`);
  if (!reference.trim()) throw new Error("A reference is required");
  if (!user || user.deleting) throw new ConvexError("USER_NOT_FOUND");
  const granted = await grantGiftCredits(ctx, user._id, credits, reference.trim());
  const balance = await ctx.db.query("creditBalances").withIndex("by_user", (q) => q.eq("userId", user._id)).unique();
  return { granted, gift: balance?.gift ?? 0, paid: balance?.paid ?? 0 };
}

/** The dashboard's gift button. `requestId` identifies one confirmation, so a retry adds nothing. */
export const giftCredits = mutation({
  args: { userId: v.id("users"), credits: v.number(), requestId: v.string() },
  handler: async (ctx, { userId, credits, requestId }) => {
    await requireMarketplaceAdmin(ctx);
    if (!requestId.trim()) throw new Error("A request ID is required");
    return await giveCredits(ctx, await ctx.db.get(userId), credits, `dashboard:${requestId.trim()}`);
  },
});

/**
 * Adds free generations to one account, such as an internal test account. Internal, so it runs only from
 * the Convex dashboard or CLI. `reference` names the grant; running the same one again adds nothing.
 */
export const grantCredits = internalMutation({
  args: { clerkId: v.string(), credits: v.number(), reference: v.string() },
  handler: async (ctx, { clerkId, credits, reference }) => {
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId)).unique();
    return await giveCredits(ctx, user, credits, reference);
  },
});
