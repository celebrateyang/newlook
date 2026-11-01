import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type Context = QueryCtx | MutationCtx;
// Explicit server-side release gate, independent of city and capability switches.
export const MARKETPLACE_IMPLEMENTATION_READY = process.env.MARKETPLACE_IMPLEMENTATION_READY === "1";
// Explicitly pinned to this project's development deployment. This is a
// temporary text-only test path, not a production release switch.
export function developmentTextTestEnabled(): boolean {
  return process.env.CONVEX_CLOUD_URL === "https://usable-quail-262.convex.cloud" && process.env.MARKETPLACE_DEV_TEXT_TEST === "1";
}
export function developmentPhotoTestEnabled(): boolean {
  return developmentTextTestEnabled() && process.env.MARKETPLACE_DEV_PHOTO_TEST === "1";
}
export function marketplacePhotosEnabled(): boolean {
  return MARKETPLACE_IMPLEMENTATION_READY || developmentPhotoTestEnabled();
}
const operationRetentionMs = 90 * 24 * 60 * 60 * 1000;

export async function requireMarketplaceIdentity(ctx: Context): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("UNAUTHENTICATED");
  const [deleted, user] = await Promise.all([
    ctx.db.query("deletedAccounts").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique(),
    ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique(),
  ]);
  if (deleted || user?.deleting) throw new ConvexError("ACCOUNT_DELETION_REQUESTED");
  return identity.subject;
}

export async function requireMarketplaceAdmin(ctx: Context): Promise<string> {
  const actor = await requireMarketplaceIdentity(ctx);
  const admins = (process.env.MARKETPLACE_ADMIN_CLERK_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean);
  if (!admins.includes(actor)) throw new ConvexError("FORBIDDEN");
  return actor;
}

export function requireVersion(actual: number, expected: number): void {
  if (!Number.isSafeInteger(expected) || expected < 0 || expected >= Number.MAX_SAFE_INTEGER || actual !== expected) throw new ConvexError("VERSION_CONFLICT");
}

export async function marketplaceEnabled(ctx: Context, capability: "publish" | "offers", cityCode: string): Promise<boolean> {
  if (developmentTextTestEnabled() && cityCode === "3101") return true;
  return configuredMarketplaceEnabled(ctx, capability, cityCode, MARKETPLACE_IMPLEMENTATION_READY);
}

// Exported separately to verify closed/open configuration combinations without
// changing the production-readiness constant in tests.
export async function configuredMarketplaceEnabled(ctx: Context, capability: "publish" | "offers", cityCode: string, implementationReady: boolean): Promise<boolean> {
  if (!implementationReady) return false;
  const [settings, region] = await Promise.all([
    ctx.db.query("marketplaceSettings").withIndex("by_key", q => q.eq("key", "global")).unique(),
    ctx.db.query("marketplaceRegions").withIndex("by_city", q => q.eq("cityCode", cityCode)).unique(),
  ]);
  return !!region?.enabled && !!settings && (capability === "publish" ? settings.publishEnabled : settings.offersEnabled);
}

// The fingerprint must be derived on the server from every semantic input.
// Invoke this and rememberOperation in the same mutation as the business change.
export async function previousOperation(ctx: MutationCtx, actor: string, kind: string, key: string, fingerprint: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key)) throw new ConvexError("INVALID_IDEMPOTENCY_KEY");
  const previous = await ctx.db.query("marketplaceOperations").withIndex("by_actor_kind_key", q => q.eq("actor", actor).eq("kind", kind).eq("key", key)).unique();
  if (!previous) return null;
  if (previous.fingerprint !== fingerprint) throw new ConvexError("IDEMPOTENCY_CONFLICT");
  return previous.result;
}

export async function rememberOperation(ctx: MutationCtx, actor: string, kind: string, key: string, fingerprint: string, result: string, now: number): Promise<void> {
  await ctx.db.insert("marketplaceOperations", { actor, kind, key, fingerprint, result, createdAt: now, expiresAt: now + operationRetentionMs });
}
