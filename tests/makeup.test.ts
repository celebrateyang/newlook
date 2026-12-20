import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { MAKEUP_LOOKS, MAKEUP_LOOK_SLUGS } from "../shared/look";
import { buildMakeupTryOnPrompt, MAKEUP_LOOK_PROMPTS, MAKEUP_TRY_ON_PROMPT_VERSION } from "../src/lib/ai/prompts/makeup-try-on";
import { makeupTutorial, MAKEUP_AREAS } from "../src/lib/makeup/tutorials";

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/generations.ts": () => import("../convex/generations"),
  "../convex/polls.ts": () => import("../convex/polls"),
  "../convex/shares.ts": () => import("../convex/shares"),
};

test("every makeup look has a prompt and a complete bilingual tutorial without brands", () => {
  expect(MAKEUP_TRY_ON_PROMPT_VERSION).toBe("makeup-try-on-v1");
  for (const slug of MAKEUP_LOOK_SLUGS) {
    expect(MAKEUP_LOOK_PROMPTS[slug].length).toBeGreaterThan(80);
    for (const locale of ["en", "zh"] as const) {
      const tutorial = makeupTutorial(slug, locale)!;
      expect(tutorial.steps.map((step) => step.area)).toEqual(MAKEUP_AREAS);
      for (const step of tutorial.steps) expect(step.detail.length).toBeGreaterThan(5);
    }
  }
  expect(makeupTutorial("not-a-look", "en")).toBeUndefined();
});

test("makeup prompt locks identity and forbids beauty-filter edits", () => {
  const prompt = buildMakeupTryOnPrompt("korean-glow");
  for (const rule of ["Preserve the person's exact identity", "must not blur, smooth or airbrush the skin", "Do not slim the face, enlarge the eyes", "Keep the hairstyle, hair color", "replace it with the described look"]) expect(prompt).toContain(rule);
  expect(prompt).toContain(MAKEUP_LOOK_PROMPTS["korean-glow"]);
});

async function setup() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" });
  const { uploadId } = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { clerkId: "owner", locale: "zh", credits: 0, createdAt: Date.now() });
    await ctx.db.insert("users", { clerkId: "other", locale: "en", credits: 0, createdAt: Date.now() });
    const uploadId = await ctx.db.insert("uploads", { userId, type: "original", r2Key: "uploads/user_owner/original_a.webp", mimeType: "image/webp", size: 100, createdAt: Date.now() });
    return { uploadId };
  });
  return { t, owner, other, uploadId };
}

test("makeup generations reserve a credit, stay private and read back as makeup everywhere", async () => {
  const { t, owner, other } = await setup();
  const args = { uploadKey: "uploads/user_owner/original_a.webp", provider: "openai", model: "test", promptVersion: MAKEUP_TRY_ON_PROMPT_VERSION };
  await expect(owner.mutation(api.generations.startMakeup, { ...args, lookSlug: "glitter-everywhere" })).rejects.toThrow("Unsupported makeup look");
  await expect(other.mutation(api.generations.startMakeup, { ...args, lookSlug: "korean-glow" })).rejects.toThrow("Upload not found");
  const before = (await owner.query(api.generations.quotaMine, {})).remaining;
  const generationId = await owner.mutation(api.generations.startMakeup, { ...args, lookSlug: "korean-glow" });
  expect((await owner.query(api.generations.quotaMine, {})).remaining).toBe(before - 1);
  await owner.mutation(api.generations.complete, { generationId, r2Keys: [`generations/user_owner/gen_${generationId}_a.webp`], view: "front", durationMs: 10, taskType: "makeup_try_on" });

  const mine = await owner.query(api.generations.getMine, { generationId });
  expect(mine?.subject).toMatchObject({ kind: "makeup", makeupLookSlug: "korean-glow", nameZh: "韩系水光" });
  expect(mine?.hairstyle).toBeNull();
  expect(await other.query(api.generations.getMine, { generationId })).toBeNull();

  const latest = await owner.query(api.generations.latestMine, {});
  expect(latest && "subject" in latest ? latest.subject?.makeupLookSlug : undefined).toBe("korean-glow");
  const history = await owner.query(api.generations.historyMine, { paginationOpts: { numItems: 5, cursor: null } });
  expect(history.page[0]).toMatchObject({ kind: "makeup", name: MAKEUP_LOOKS.find((look) => look.slug === "korean-glow")!.name, nameZh: "韩系水光" });

  await t.run(async (ctx) => { await ctx.db.insert("uploads", { userId: (await ctx.db.get(generationId))!.userId, type: "side", r2Key: "uploads/user_owner/side_a.webp", mimeType: "image/webp", size: 100, createdAt: Date.now() }); });
  await expect(owner.mutation(api.generations.startSide, { generationId, uploadKey: "uploads/user_owner/side_a.webp" })).rejects.toThrow("only available for hairstyles");
});

test("a failed makeup generation refunds its credit", async () => {
  const { owner } = await setup();
  const before = (await owner.query(api.generations.quotaMine, {})).remaining;
  const generationId = await owner.mutation(api.generations.startMakeup, { uploadKey: "uploads/user_owner/original_a.webp", lookSlug: "retro-hong-kong", provider: "openai", model: "test", promptVersion: MAKEUP_TRY_ON_PROMPT_VERSION });
  await owner.mutation(api.generations.fail, { generationId, durationMs: 5, errorCode: "generation_failed", taskType: "makeup_try_on" });
  expect((await owner.query(api.generations.quotaMine, {})).remaining).toBe(before);
});
