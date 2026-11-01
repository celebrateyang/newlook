import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";

const modules = { "../convex/_generated/server.js": () => import("../convex/_generated/server"), "../convex/hairRequests.ts": () => import("../convex/hairRequests"), "../convex/privacy.ts": () => import("../convex/privacy"), "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup") };
function input() { const now = Date.now(); return { title: "Want a shorter style", region: { provinceCode: "31", cityCode: "3101", districtCode: "310104" }, services: ["cut" as const], description: "I would like a practical shorter hairstyle with easy daily maintenance.", currentLength: "shoulder", unacceptableChanges: "no bleaching", availability: [{ start: now + 86400_000, end: now + 90000_000 }], adjacentAllowed: false, expectedVersion: 0, idempotencyKey: "draft-request-key-00001" }; }

test("drafts require identity, valid fields and server-side ownership", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" }), args = input();
  await expect(t.mutation(api.hairRequests.save, args)).rejects.toThrow("UNAUTHENTICATED");
  await expect(owner.mutation(api.hairRequests.save, { ...args, description: "short" })).rejects.toThrow("INVALID_REQUEST");
  await expect(owner.mutation(api.hairRequests.save, { ...args, description: "Call me at 13800138000 for the hairstyle." })).rejects.toThrow("INVALID_REQUEST");
  const saved = await owner.mutation(api.hairRequests.save, args);
  const requestId = (await t.run(async ctx => ctx.db.normalizeId("hairRequests", saved.requestId)))!;
  expect(await other.query(api.hairRequests.getMine, { requestId })).toBeNull();
  await expect(other.mutation(api.hairRequests.save, { ...args, requestId, expectedVersion: 1, idempotencyKey: "other-save-key-000001" })).rejects.toThrow("NOT_FOUND");
});

test("retries and competing edits keep a single versioned draft; publishing remains closed", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), args = input();
  const [first, retry] = await Promise.all([owner.mutation(api.hairRequests.save, args), owner.mutation(api.hairRequests.save, args)]);
  expect(retry).toEqual(first);
  const requestId = (await t.run(async ctx => ctx.db.normalizeId("hairRequests", first.requestId)))!;
  await expect(owner.mutation(api.hairRequests.save, { ...args, title: "Different title" })).rejects.toThrow("IDEMPOTENCY_CONFLICT");
  const changes = await Promise.allSettled([owner.mutation(api.hairRequests.save, { ...args, requestId, expectedVersion: 1, idempotencyKey: "edit-request-key-00001" }), owner.mutation(api.hairRequests.save, { ...args, requestId, expectedVersion: 1, idempotencyKey: "edit-request-key-00002" })]);
  expect(changes.filter(value => value.status === "fulfilled")).toHaveLength(1);
  await expect(owner.mutation(api.hairRequests.publish, { requestId, expectedVersion: 2, audienceConsent: true, idempotencyKey: "publish-request-key-001" })).rejects.toThrow("MARKETPLACE_CLOSED");
  expect((await owner.query(api.hairRequests.getMine, { requestId }))?.status).toBe("draft");
});

test("account deletion removes private drafts even when no app user record exists", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" });
  await owner.mutation(api.hairRequests.save, input());
  await owner.mutation(api.privacy.erase, { scope: "account" });
  expect(await t.run(ctx => ctx.db.query("hairRequests").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("marketplaceOperations").collect())).toHaveLength(0);
});
