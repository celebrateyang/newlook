import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { configuredMarketplaceEnabled, marketplaceEnabled } from "../convex/marketplaceFoundation";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/marketplaceAdmin.ts": () => import("../convex/marketplaceAdmin"),
  "../convex/marketplaceTest.ts": () => import("../convex/marketplaceTest"),
  "../convex/privacy.ts": () => import("../convex/privacy"),
  "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup"),
};
const settings = makeFunctionReference<"query", Record<string, never>, { global: { version: number; publishEnabled: boolean }; implementationReady: boolean }>("marketplaceAdmin:settings");
const setGlobal = makeFunctionReference<"mutation", { publishEnabled: boolean; offersEnabled: boolean; reason: string; expectedVersion: number; idempotencyKey: string }, number>("marketplaceAdmin:setGlobal");
const setRegion = makeFunctionReference<"mutation", { provinceCode: string; cityCode: string; enabled: boolean; reason: string; expectedVersion: number; idempotencyKey: string }, number>("marketplaceAdmin:setRegion");
const eraseAccount = makeFunctionReference<"mutation", { scope: "account" }, unknown>("privacy:erase");
const globalArgs = { publishEnabled: true, offersEnabled: true, reason: "test configuration", expectedVersion: 0, idempotencyKey: "global-key-00000001" };
const regionArgs = { provinceCode: "31", cityCode: "3101", enabled: true, reason: "test region", expectedVersion: 0, idempotencyKey: "region-key-00000001" };

beforeEach(() => vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "admin-one, admin-two"));
afterEach(() => vi.unstubAllEnvs());

test("only authenticated, active whitelist members can read or change settings", async () => {
  const t = convexTest(schema, modules);
  await expect(t.query(settings, {})).rejects.toThrow("UNAUTHENTICATED");
  await expect(t.withIdentity({ subject: "ordinary" }).mutation(setGlobal, globalArgs)).rejects.toThrow("FORBIDDEN");
  const admin = t.withIdentity({ subject: "admin-one" });
  expect(await admin.query(settings, {})).toMatchObject({ global: { version: 0, publishEnabled: false }, implementationReady: false });
  await t.run(ctx => ctx.db.insert("deletedAccounts", { clerkId: "admin-one", createdAt: Date.now() }));
  await expect(admin.mutation(setGlobal, globalArgs)).rejects.toThrow("ACCOUNT_DELETION_REQUESTED");
  vi.stubEnv("MARKETPLACE_ADMIN_CLERK_IDS", "");
  await expect(t.withIdentity({ subject: "admin-two" }).query(settings, {})).rejects.toThrow("FORBIDDEN");
});

test("retries are stable, fingerprint reuse and stale versions fail, audit is transactional", async () => {
  const t = convexTest(schema, modules), admin = t.withIdentity({ subject: "admin-one" });
  expect(await admin.mutation(setGlobal, globalArgs)).toBe(1);
  expect(await admin.mutation(setGlobal, globalArgs)).toBe(1);
  await expect(admin.mutation(setGlobal, { ...globalArgs, offersEnabled: false })).rejects.toThrow("IDEMPOTENCY_CONFLICT");
  await expect(admin.mutation(setGlobal, { ...globalArgs, idempotencyKey: "another-key-0000001" })).rejects.toThrow("VERSION_CONFLICT");
  expect(await t.run(ctx => ctx.db.query("marketplaceEvents").collect())).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("marketplaceOperations").collect())).toHaveLength(1);
});

test("concurrent identical operations produce a single committed update", async () => {
  const t = convexTest(schema, modules), admin = t.withIdentity({ subject: "admin-one" });
  expect(await Promise.all([admin.mutation(setGlobal, globalArgs), admin.mutation(setGlobal, globalArgs)])).toEqual([1, 1]);
  expect(await t.run(ctx => ctx.db.query("marketplaceSettings").collect())).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("marketplaceEvents").collect())).toHaveLength(1);
});

test("competing configuration updates with the same expected version cannot both commit", async () => {
  const t = convexTest(schema, modules), admin = t.withIdentity({ subject: "admin-one" });
  const outcomes = await Promise.allSettled([
    admin.mutation(setGlobal, globalArgs),
    admin.mutation(setGlobal, { ...globalArgs, publishEnabled: false, idempotencyKey: "competing-key-00001" }),
  ]);
  expect(outcomes.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(outcomes.filter(result => result.status === "rejected")).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("marketplaceEvents").collect())).toHaveLength(1);
});

test("region codes are validated and saved switches cannot bypass the implementation gate", async () => {
  const t = convexTest(schema, modules), admin = t.withIdentity({ subject: "admin-one" });
  await expect(admin.mutation(setRegion, { ...regionArgs, provinceCode: "33" })).rejects.toThrow("INVALID_REGION");
  await admin.mutation(setGlobal, globalArgs);
  await admin.mutation(setRegion, regionArgs);
  expect(await t.run(ctx => marketplaceEnabled(ctx, "publish", "3101"))).toBe(false);
  expect(await t.run(ctx => marketplaceEnabled(ctx, "offers", "3101"))).toBe(false);
});

test("text test can open only the explicitly pinned development deployment and city", async () => {
  const t = convexTest(schema, modules);
  vi.stubEnv("MARKETPLACE_DEV_TEXT_TEST", "1");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://example-production.convex.cloud");
  expect(await t.run(ctx => marketplaceEnabled(ctx, "publish", "3101"))).toBe(false);
  vi.stubEnv("CONVEX_CLOUD_URL", "https://usable-quail-262.convex.cloud");
  expect(await t.run(ctx => marketplaceEnabled(ctx, "publish", "3101"))).toBe(true);
  expect(await t.run(ctx => marketplaceEnabled(ctx, "offers", "3301"))).toBe(false);
  vi.stubEnv("MARKETPLACE_DEV_TEXT_TEST", "0");
  expect(await t.run(ctx => marketplaceEnabled(ctx, "offers", "3101"))).toBe(false);
});

test("city availability reflects server gates rather than client-selected state", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" });
  const city = makeFunctionReference<"query", { cityCode: string }, { publish: boolean; offers: boolean }>("marketplaceTest:city");
  await expect(t.query(city, { cityCode: "3101" })).rejects.toThrow("UNAUTHENTICATED");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://usable-quail-262.convex.cloud");
  vi.stubEnv("MARKETPLACE_DEV_TEXT_TEST", "1");
  expect(await owner.query(city, { cityCode: "3101" })).toEqual({ publish: true, offers: true });
  expect(await owner.query(city, { cityCode: "3301" })).toEqual({ publish: false, offers: false });
  expect(await owner.query(city, { cityCode: "invalid" })).toEqual({ publish: false, offers: false });
  vi.stubEnv("CONVEX_CLOUD_URL", "https://example-production.convex.cloud");
  expect(await owner.query(city, { cityCode: "3101" })).toEqual({ publish: false, offers: false });
});

test("production-ready access still requires both the matching city and capability switches", async () => {
  const t = convexTest(schema, modules), admin = t.withIdentity({ subject: "admin-one" });
  expect(await t.run(ctx => configuredMarketplaceEnabled(ctx, "publish", "3101", true))).toBe(false);
  await admin.mutation(setGlobal, { ...globalArgs, offersEnabled: false });
  await admin.mutation(setRegion, regionArgs);
  expect(await t.run(ctx => configuredMarketplaceEnabled(ctx, "publish", "3101", true))).toBe(true);
  expect(await t.run(ctx => configuredMarketplaceEnabled(ctx, "offers", "3101", true))).toBe(false);
  expect(await t.run(ctx => configuredMarketplaceEnabled(ctx, "publish", "3301", true))).toBe(false);
  expect(await t.run(ctx => configuredMarketplaceEnabled(ctx, "publish", "3101", false))).toBe(false);
});

test("account deletion clears retry records and anonymizes configuration audit", async () => {
  const t = convexTest(schema, modules), admin = t.withIdentity({ subject: "admin-one" });
  await admin.mutation(setGlobal, globalArgs);
  await admin.mutation(eraseAccount, { scope: "account" });
  expect(await t.run(ctx => ctx.db.query("marketplaceOperations").collect())).toHaveLength(0);
  const events = await t.run(ctx => ctx.db.query("marketplaceEvents").collect());
  expect(events).toHaveLength(1);
  expect(events[0].actor).toBeUndefined();
  expect(events[0].reason).toBeUndefined();
  await expect(admin.query(settings, {})).rejects.toThrow("ACCOUNT_DELETION_REQUESTED");
});
