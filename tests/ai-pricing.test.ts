import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { AI_PRICING_VERSION, imageCallCost, textCallCost } from "../shared/ai-pricing";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/generations.ts": () => import("../convex/generations"),
};

test("image calls are priced per token type from OpenAI's usage object", () => {
  // 200 text + 1,000 image input tokens, 4,000 image output tokens at $5 / $8 / $30 per 1M.
  const cost = imageCallCost("gpt-image-2.5-sunburst", { input_tokens: 1200, output_tokens: 4000, total_tokens: 5200, input_tokens_details: { text_tokens: 200, image_tokens: 1000 }, output_tokens_details: { image_tokens: 4000, text_tokens: 0 } });
  expect(cost).toEqual({ costUsd: 0.129, inputTokens: 1200, outputTokens: 4000, pricingVersion: AI_PRICING_VERSION });
  // Dated snapshots use the same price; without a breakdown everything is priced at the image rate.
  expect(imageCallCost("gpt-image-2.5-sunburst-2026-09-08", { input_tokens: 1000, output_tokens: 1000 })?.costUsd).toBe(0.038);
  expect(imageCallCost("some-unpriced-model", { input_tokens: 1, output_tokens: 1 })).toBeUndefined();
  expect(imageCallCost("gpt-image-2.5-sunburst", undefined)).toBeUndefined();
});

test("analysis calls charge cached input at the cached rate", () => {
  // 10,000 input (4,000 cached) + 2,000 output at $0.40 / $0.10 / $1.60 per 1M.
  expect(textCallCost("gpt-4.1-mini", { input_tokens: 10000, output_tokens: 2000, input_tokens_details: { cached_tokens: 4000 } })?.costUsd).toBe(0.0060);
  expect(textCallCost("gpt-4.1-mini-2025-04-14", { input_tokens: 1000000, output_tokens: 0 })?.costUsd).toBe(0.4);
  expect(textCallCost("gpt-4.1-mini", { input_tokens: -1, output_tokens: 0 })).toBeUndefined();
});

test("a completed generation stores its priced usage, and nonsense values are dropped", async () => {
  const t = convexTest(schema, modules), now = Date.now();
  const generationIds = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { clerkId: "owner", locale: "en", credits: 0, createdAt: now });
    const uploadId = await ctx.db.insert("uploads", { userId, type: "original", r2Key: "originals/user_owner/a.webp", mimeType: "image/webp", size: 1, createdAt: now });
    const base = { userId, uploadId, kind: "makeup" as const, makeupLookSlug: "korean-glow", provider: "openai", model: "gpt-image-2.5-sunburst", promptVersion: "v1", status: "processing" as const, creditsUsed: 0, createdAt: now };
    return [await ctx.db.insert("generations", base), await ctx.db.insert("generations", base)];
  });
  const owner = t.withIdentity({ subject: "owner" });
  const cost = { costUsd: 0.129, inputTokens: 1200, outputTokens: 4000, pricingVersion: AI_PRICING_VERSION };
  await owner.mutation(api.generations.complete, { generationId: generationIds[0], r2Keys: [`generations/user_owner/gen_${generationIds[0]}_a.webp`], durationMs: 1000, taskType: "makeup_try_on", cost });
  await owner.mutation(api.generations.fail, { generationId: generationIds[1], durationMs: 1000, errorCode: "generation_failed", taskType: "makeup_try_on", cost: { ...cost, costUsd: -3 } });
  const rows = await t.run((ctx) => ctx.db.query("modelUsage").collect());
  expect(rows.find((row) => row.status === "completed")).toMatchObject({ estimatedCostUsd: 0.129, inputTokens: 1200, outputTokens: 4000, pricingVersion: AI_PRICING_VERSION });
  expect(rows.find((row) => row.status === "failed")?.estimatedCostUsd).toBeUndefined();
});
