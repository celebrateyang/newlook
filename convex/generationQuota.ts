import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { DAILY_ANALYSIS_LIMIT, DAILY_FREE_GENERATIONS, PAID_CREDIT_VALIDITY_MS, WELCOME_CREDITS } from "../shared/credits";

const DAY = 86_400_000;
const OFFSET = 8 * 3_600_000;

export function quotaDay(now = Date.now()) {
  const start = Math.floor((now + OFFSET) / DAY) * DAY - OFFSET;
  return { start, resetAt: start + DAY };
}

async function dayRow(ctx: QueryCtx, userId: Id<"users">, start: number) {
  return ctx.db.query("generationQuotas").withIndex("by_user_day", q => q.eq("userId", userId).eq("dayStart", start)).unique();
}

async function dailyUsed(ctx: QueryCtx, userId: Id<"users">, start: number) {
  const row = await dayRow(ctx, userId, start);
  if (row) return row.used;
  // Include generations created earlier on the day the ledger is deployed.
  return (await ctx.db.query("generations").withIndex("by_user_created", q => q.eq("userId", userId).gte("createdAt", start)).take(DAILY_FREE_GENERATIONS)).length;
}

function balanceView(balance: Doc<"creditBalances"> | null, now: number) {
  if (!balance) return { gift: WELCOME_CREDITS, paid: 0, paidExpiresAt: undefined as number | undefined };
  const expired = balance.paidExpiresAt !== undefined && balance.paidExpiresAt <= now;
  return { gift: balance.gift, paid: expired ? 0 : balance.paid, paidExpiresAt: expired ? undefined : balance.paidExpiresAt };
}

export async function readCredits(ctx: QueryCtx, userId: Id<"users">, now = Date.now()) {
  const { start, resetAt } = quotaDay(now);
  const used = Math.min(DAILY_FREE_GENERATIONS, await dailyUsed(ctx, userId, start));
  const balance = balanceView(await ctx.db.query("creditBalances").withIndex("by_user", q => q.eq("userId", userId)).unique(), now);
  const dailyRemaining = DAILY_FREE_GENERATIONS - used;
  return {
    daily: { limit: DAILY_FREE_GENERATIONS, used, remaining: dailyRemaining, resetAt },
    gift: balance.gift, paid: balance.paid, paidExpiresAt: balance.paidExpiresAt,
    remaining: dailyRemaining + balance.gift + balance.paid, resetAt, timezone: "Asia/Shanghai" as const,
  };
}

export function emptyCredits(now = Date.now()) {
  const { resetAt } = quotaDay(now);
  return { daily: { limit: DAILY_FREE_GENERATIONS, used: 0, remaining: DAILY_FREE_GENERATIONS, resetAt }, gift: WELCOME_CREDITS, paid: 0, paidExpiresAt: undefined, remaining: DAILY_FREE_GENERATIONS + WELCOME_CREDITS, resetAt, timezone: "Asia/Shanghai" as const };
}

/** Returns the balance row, granting the one-time welcome credits on first use. */
export async function ensureBalance(ctx: MutationCtx, userId: Id<"users">, now = Date.now()) {
  const existing = await ctx.db.query("creditBalances").withIndex("by_user", q => q.eq("userId", userId)).unique();
  if (existing) {
    if (existing.paid > 0 && existing.paidExpiresAt !== undefined && existing.paidExpiresAt <= now) {
      await ctx.db.insert("creditTransactions", { userId, bucket: "paid", amount: -existing.paid, reason: "expire", createdAt: now });
      await ctx.db.patch(existing._id, { paid: 0, paidExpiresAt: undefined, updatedAt: now });
      return { ...existing, paid: 0, paidExpiresAt: undefined };
    }
    return existing;
  }
  const id = await ctx.db.insert("creditBalances", { userId, gift: WELCOME_CREDITS, paid: 0, createdAt: now });
  await ctx.db.insert("creditTransactions", { userId, bucket: "gift", amount: WELCOME_CREDITS, reason: "welcome", idempotencyKey: `welcome:${userId}`, createdAt: now });
  return (await ctx.db.get(id))!;
}

/** Spends one generation (daily free, then gift, then paid) and returns the reservation entry. */
export async function reserveGeneration(ctx: MutationCtx, userId: Id<"users">) {
  const now = Date.now();
  const { start, resetAt } = quotaDay(now);
  const balance = await ensureBalance(ctx, userId, now);
  const used = await dailyUsed(ctx, userId, start);
  let bucket: "daily" | "gift" | "paid";
  if (used < DAILY_FREE_GENERATIONS) {
    bucket = "daily";
    const row = await dayRow(ctx, userId, start);
    if (row) await ctx.db.patch(row._id, { used: used + 1 });
    else await ctx.db.insert("generationQuotas", { userId, dayStart: start, used: used + 1 });
  } else if (balance.gift > 0) {
    bucket = "gift";
    await ctx.db.patch(balance._id, { gift: balance.gift - 1, updatedAt: now });
  } else if (balance.paid > 0) {
    bucket = "paid";
    await ctx.db.patch(balance._id, { paid: balance.paid - 1, updatedAt: now });
  } else {
    throw new ConvexError({ code: "NO_GENERATION_CREDITS", resetAt });
  }
  return await ctx.db.insert("creditTransactions", { userId, bucket, amount: -1, reason: "generation", dayStart: bucket === "daily" ? start : undefined, createdAt: now });
}

/** Marks a reservation as delivered so it can no longer be refunded. */
export async function settleReservation(ctx: MutationCtx, entryId: Id<"creditTransactions">, userId: Id<"users">) {
  const entry = await ctx.db.get(entryId);
  if (!entry || entry.userId !== userId || entry.reason !== "generation" || entry.refundedAt || entry.settledAt) throw new Error("Credit reservation not found");
  await ctx.db.patch(entryId, { settledAt: Date.now() });
}

/** Returns one reserved generation to the bucket it came from. Safe to call more than once. */
export async function refundReservation(ctx: MutationCtx, entryId: Id<"creditTransactions">, userId: Id<"users">) {
  const entry = await ctx.db.get(entryId);
  if (!entry || entry.userId !== userId || entry.reason !== "generation" || entry.refundedAt || entry.settledAt) return false;
  const now = Date.now();
  if (entry.bucket === "daily") {
    const { start } = quotaDay(now);
    const row = entry.dayStart === start ? await dayRow(ctx, userId, start) : null;
    if (row && row.used > 0) await ctx.db.patch(row._id, { used: row.used - 1 });
  } else {
    const balance = await ensureBalance(ctx, userId, now);
    await ctx.db.patch(balance._id, entry.bucket === "gift" ? { gift: balance.gift + 1, updatedAt: now } : { paid: balance.paid + 1, updatedAt: now });
  }
  await ctx.db.patch(entryId, { refundedAt: now });
  await ctx.db.insert("creditTransactions", { userId, bucket: entry.bucket, amount: 1, reason: "refund", relatedGenerationId: entry.relatedGenerationId, createdAt: now });
  return true;
}

/** Adds purchased credits and extends every paid credit to a year from this purchase. */
export async function grantPaidCredits(ctx: MutationCtx, userId: Id<"users">, credits: number, orderId: Id<"orders">, now = Date.now()) {
  const idempotencyKey = `order:${orderId}`;
  if (await ctx.db.query("creditTransactions").withIndex("by_idempotency", q => q.eq("idempotencyKey", idempotencyKey)).first()) return false;
  const balance = await ensureBalance(ctx, userId, now);
  await ctx.db.patch(balance._id, { paid: balance.paid + credits, paidExpiresAt: now + PAID_CREDIT_VALIDITY_MS, updatedAt: now });
  await ctx.db.insert("creditTransactions", { userId, bucket: "paid", amount: credits, reason: "purchase", relatedOrderId: orderId, idempotencyKey, createdAt: now });
  return true;
}

/** Adds free credits by hand and records them as an adjustment. Repeating a reference changes nothing. */
export async function grantGiftCredits(ctx: MutationCtx, userId: Id<"users">, credits: number, reference: string, now = Date.now()) {
  const idempotencyKey = `adjustment:${reference}`;
  if (await ctx.db.query("creditTransactions").withIndex("by_idempotency", q => q.eq("idempotencyKey", idempotencyKey)).first()) return false;
  const balance = await ensureBalance(ctx, userId, now);
  await ctx.db.patch(balance._id, { gift: balance.gift + credits, updatedAt: now });
  await ctx.db.insert("creditTransactions", { userId, bucket: "gift", amount: credits, reason: "adjustment", idempotencyKey, createdAt: now });
  return true;
}

export async function reserveAnalysis(ctx: MutationCtx, userId: Id<"users">) {
  const { start, resetAt } = quotaDay();
  const row = await dayRow(ctx, userId, start);
  const used = row?.analysisUsed ?? 0;
  if (used >= DAILY_ANALYSIS_LIMIT) throw new ConvexError({ code: "DAILY_ANALYSIS_LIMIT", resetAt });
  if (row) await ctx.db.patch(row._id, { analysisUsed: used + 1 });
  else await ctx.db.insert("generationQuotas", { userId, dayStart: start, used: await dailyUsed(ctx, userId, start), analysisUsed: 1 });
}
