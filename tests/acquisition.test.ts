import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { ACQUISITION_MAX_AGE_MS, ACQUISITION_SIGNUP_WINDOW_MS, captureFirstTouch, sanitizeAcquisition } from "../shared/acquisition";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/acquisitions.ts": () => import("../convex/acquisitions"),
  "../convex/privacy.ts": () => import("../convex/privacy"),
  "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup"),
};
const NOW = new Date("2026-12-09T12:00:00Z").getTime();
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); for (const key of ["CLOUDFLARE_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"]) vi.stubEnv(key, "test"); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

test("first touch keeps only the referrer host, utm labels and landing category", () => {
  const record = captureFirstTouch("https://newself.cc/zh/?utm_source=XiaoHongShu&utm_medium=social&utm_campaign=冬季短发&gclid=abc", "https://www.xiaohongshu.com/explore/123?token=secret", "/zh/", NOW);
  expect(record).toEqual({ firstSeenAt: NOW, landingPath: "/zh/", referrerHost: "xiaohongshu.com", utmSource: "xiaohongshu", utmMedium: "social", utmCampaign: "冬季短发" });
});

test("internal, sign-in and missing referrers are treated as direct", () => {
  for (const referrer of ["", "https://newself.cc/en/upload", "https://www.newself.cc/", "https://accounts.newself.cc/sign-in", "https://able-cat-1.clerk.accounts.dev/", "not a url"]) {
    expect(captureFirstTouch("https://newself.cc/en/", referrer, "/en/", NOW).referrerHost).toBeUndefined();
  }
});

test("sanitizing rejects identifying or malformed values", () => {
  expect(sanitizeAcquisition({ firstSeenAt: NOW, utmSource: "someone@example.com", utmCampaign: "13800138000", utmTerm: "https://x.y", referrerHost: "bad host", landingPath: "/zh/results/abc123" }, NOW)).toEqual({ firstSeenAt: NOW });
  expect(sanitizeAcquisition({ firstSeenAt: NOW - ACQUISITION_MAX_AGE_MS - 1 }, NOW)).toBeNull();
  expect(sanitizeAcquisition({ firstSeenAt: NOW + 60 * 60 * 1000 }, NOW)).toBeNull();
  expect(sanitizeAcquisition(null, NOW)).toBeNull();
  expect(sanitizeAcquisition({ firstSeenAt: NOW, utmSource: "x".repeat(101) }, NOW)).toEqual({ firstSeenAt: NOW });
});

test("records once for a new account and ignores old accounts", async () => {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "user_new" });
  const input = { firstSeenAt: NOW - 1000, referrerHost: "google.com", landingPath: "/zh/" };
  await expect(t.mutation(api.acquisitions.record, { ...input, signedUpAt: NOW })).rejects.toThrow("Unauthenticated");
  expect(await owner.mutation(api.acquisitions.record, { ...input, signedUpAt: NOW - 1000 })).toEqual({ recorded: true });
  expect(await owner.mutation(api.acquisitions.record, { ...input, referrerHost: "bing.com", signedUpAt: NOW - 1000 })).toMatchObject({ recorded: false, reason: "exists" });
  const old = t.withIdentity({ subject: "user_old" });
  expect(await old.mutation(api.acquisitions.record, { ...input, signedUpAt: NOW - ACQUISITION_SIGNUP_WINDOW_MS - 1 })).toMatchObject({ recorded: false, reason: "not_new" });
  const rows = await t.run(ctx => ctx.db.query("userAcquisitions").collect());
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ clerkId: "user_new", referrerHost: "google.com", landingPath: "/zh/", signedUpAt: NOW - 1000 });
});

test("server re-sanitizes direct mutation input", async () => {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "user_new" });
  await owner.mutation(api.acquisitions.record, { firstSeenAt: NOW, utmSource: "me@example.com", referrerHost: "Example.COM", signedUpAt: NOW });
  const [row] = await t.run(ctx => ctx.db.query("userAcquisitions").collect());
  expect(row.utmSource).toBeUndefined();
  expect(row.referrerHost).toBe("example.com");
  await expect(t.withIdentity({ subject: "user_other" }).mutation(api.acquisitions.record, { firstSeenAt: 0, signedUpAt: NOW })).rejects.toThrow("Invalid acquisition");
});

test("account deletion removes the acquisition record and blocks new ones", async () => {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "user_new" });
  await owner.mutation(api.acquisitions.record, { firstSeenAt: NOW, utmSource: "wechat", signedUpAt: NOW });
  await owner.mutation(api.privacy.erase, { scope: "account" });
  expect(await t.run(ctx => ctx.db.query("userAcquisitions").collect())).toHaveLength(0);
  expect(await owner.mutation(api.acquisitions.record, { firstSeenAt: NOW, signedUpAt: NOW })).toMatchObject({ recorded: false, reason: "deleted" });
});
