import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";

const modules = { "../convex/_generated/server.js": () => import("../convex/_generated/server"), "../convex/marketplaceNotifications.ts": () => import("../convex/marketplaceNotifications") };
test("notifications are visible and markable only by their recipient", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" }), now = Date.now();
  const id = await t.run(async ctx => {
    const eventId = await ctx.db.insert("marketplaceEvents", { actor: "other", subjectType: "request", subjectId: "private", type: "photo_requested", version: 1, createdAt: now, expiresAt: now + 10000 });
    return ctx.db.insert("notifications", { recipient: "owner", eventId, category: "photo_requested", subjectType: "request", subjectId: "private", createdAt: now, expiresAt: now + 10000 });
  });
  expect((await other.query(api.marketplaceNotifications.mine, { paginationOpts: { cursor: null, numItems: 10 } })).page).toHaveLength(0);
  await expect(other.mutation(api.marketplaceNotifications.markRead, { notificationId: id })).rejects.toThrow("NOT_FOUND");
  expect((await owner.query(api.marketplaceNotifications.mine, { paginationOpts: { cursor: null, numItems: 10 } })).page).toHaveLength(1);
  expect(await owner.query(api.marketplaceNotifications.unreadCount, {})).toBe(1);
  expect(await other.query(api.marketplaceNotifications.unreadCount, {})).toBe(0);
  await owner.mutation(api.marketplaceNotifications.markRead, { notificationId: id });
  expect(await owner.query(api.marketplaceNotifications.unreadCount, {})).toBe(0);
  const first = (await t.run(ctx => ctx.db.get(id)))!.readAt;
  await owner.mutation(api.marketplaceNotifications.markRead, { notificationId: id });
  expect((await t.run(ctx => ctx.db.get(id)))!.readAt).toBe(first);
});
