import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { ALL_PALETTE_COLORS, MAKEUP_LOOKS, SEASON_PALETTES, colorSeason, normalizeLook, photoDirection, type LookReport } from "../shared/look";
import { buildLookAnalysisPrompt } from "../src/lib/ai/prompts/look-analysis";
import { savedDirection } from "../convex/advisor";
import { translator } from "../src/lib/i18n/translate";

vi.mock("server-only", () => ({}));

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/advisor.ts": () => import("../convex/advisor"),
};

const look: LookReport = {
  presentation: "masculine",
  photo: { lighting: "natural", filterSuspected: false, makeup: "none", frontal: true },
  features: { eyeShape: "almond", browShape: "straight", lipShape: "balanced", proportions: "Balanced thirds.", summary: "Soft features." },
  color: {
    skinDepth: "light", undertone: "cool", contrast: "high", season: "winter", seasonConfidence: "high", reason: "Cool, clear contrast.",
    bestColors: ["winter-navy", "winter-true-red", "winter-emerald", "winter-icy-pink", "winter-black", "winter-royal-blue"],
    avoidColors: ["autumn-mustard", "autumn-olive", "spring-peach"], tip: "Wear navy near the face.",
  },
  makeup: {
    recommendations: [{ lookSlug: "barely-there", reason: "Easy" }, { lookSlug: "retro-hong-kong", reason: "Contrast" }, { lookSlug: "bold-party", reason: "Clear colors" }],
    tips: { base: "Sheer", brows: "Fill gaps", eyes: "Thin liner", cheeks: "Cool pink", lips: "True red" },
  },
  grooming: { brows: "Tidy the tails.", beard: "light-stubble", beardReason: "Defines the jaw.", skincare: "Use a light moisturiser." },
};
const hair = { faceShape: "oval", confidence: 0.6, faceSummary: "Visible cues only", hairLength: "short", hairDensity: "medium", texture: "straight", thickness: "medium", hairline: "average", crownVolume: "balanced", recommendations: ["textured-crop", "french-crop", "buzz-cut"].map(styleSlug => ({ styleSlug, name: styleSlug, reason: "Fits", maintenance: "low" })), disclaimer: "Photo cues can be wrong" };

test("palettes and makeup library have unique ids and Chinese names", () => {
  const ids = ALL_PALETTE_COLORS.map(color => color.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const color of ALL_PALETTE_COLORS) { expect(color.hex).toMatch(/^#[0-9A-F]{6}$/); expect(color.nameZh).not.toBe(""); }
  expect(MAKEUP_LOOKS).toHaveLength(8);
  expect(new Set(MAKEUP_LOOKS.map(item => item.slug)).size).toBe(8);
});

test("normalization keeps suggested colors inside the season and avoided colors outside it", () => {
  const result = normalizeLook({ ...look, color: { ...look.color, bestColors: ["winter-navy", "autumn-rust", "winter-navy"], avoidColors: ["winter-black", "autumn-olive", "summer-lavender"] } });
  expect(result.color.bestColors.every(id => colorSeason(id) === "winter")).toBe(true);
  expect(result.color.bestColors.length).toBeGreaterThanOrEqual(4);
  expect(new Set(result.color.bestColors).size).toBe(result.color.bestColors.length);
  expect(result.color.avoidColors).toEqual(["autumn-olive", "summer-lavender"]);
});

test("unreliable photos never get a confident color season", () => {
  for (const photo of [{ filterSuspected: true }, { lighting: "warm-cast" as const }, { makeup: "full" as const }, { frontal: false }]) {
    expect(normalizeLook({ ...look, photo: { ...look.photo, ...photo } }).color.seasonConfidence).toBe("low");
  }
  expect(normalizeLook({ ...look, color: { ...look.color, season: "unclear" } }).color.seasonConfidence).toBe("low");
  expect(normalizeLook(look).color.seasonConfidence).toBe("high");
});

test("the owner's choice, then the quick check, then the report decide which options a photo gets", () => {
  expect(photoDirection({})).toBeUndefined();
  expect(photoDirection({ detected: "masculine" })).toBe("masculine");
  expect(photoDirection({ detected: "masculine", report: "feminine" })).toBe("masculine");
  expect(photoDirection({ detected: "unclear" })).toBe("unclear");
  expect(photoDirection({ detected: "unclear", report: "masculine" })).toBe("masculine");
  expect(photoDirection({ report: "feminine" })).toBe("feminine");
  expect(photoDirection({ chosen: "feminine", detected: "masculine", report: "masculine" })).toBe("feminine");
});

test("look prompt keeps hair rules and limits colors, looks and claims", () => {
  const prompt = buildLookAnalysisPrompt("zh");
  expect(prompt).toContain("Do not output match percentages");
  expect(prompt).toContain("Simplified Chinese");
  expect(prompt).toContain("not a judgement of gender identity");
  expect(prompt).toContain("never brands, shade numbers or prices");
  expect(prompt).toContain("Do not score attractiveness");
  for (const color of SEASON_PALETTES.autumn) expect(prompt).toContain(color.id);
  for (const item of MAKEUP_LOOKS) expect(prompt).toContain(item.slug);
});

test("strict JSON schema requires every property it declares", async () => {
  const { lookJsonSchema } = await import("../src/lib/ai/look-analysis");
  const check = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const value = node as { type?: string; properties?: Record<string, unknown>; required?: string[]; additionalProperties?: boolean; items?: unknown };
    if (value.type === "object") {
      expect(value.additionalProperties).toBe(false);
      expect([...(value.required ?? [])].sort()).toEqual(Object.keys(value.properties ?? {}).sort());
      Object.values(value.properties ?? {}).forEach(check);
    }
    if (value.items) check(value.items);
  };
  check(lookJsonSchema);
});

test("look reports are saved with the owner's photo", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" });
  await t.run(async ctx => { for (const clerkId of ["owner", "other"]) { const userId = await ctx.db.insert("users", { clerkId, locale: "zh", credits: 0, createdAt: Date.now() }); await ctx.db.insert("uploads", { userId, type: "original", r2Key: `${clerkId}-key`, mimeType: "image/jpeg", size: 100, createdAt: Date.now() }); } });
  const base = { key: "owner-key", preferencesJson: JSON.stringify({ lengthChange: "moderate", perm: "unsure", dailyMinutes: "15" }), locale: "zh" as const, model: "test", durationMs: 1 };
  expect(await owner.query(api.advisor.latestReport, { key: "owner-key" })).toBeNull();
  await owner.mutation(api.advisor.save, { ...base, analysisJson: JSON.stringify(hair), promptVersion: "hair-analysis-v4" });
  expect(await owner.query(api.advisor.latestReport, { key: "owner-key" })).toBeNull();
  const consultationId = await owner.mutation(api.advisor.save, { ...base, analysisJson: JSON.stringify({ ...hair, look }), promptVersion: "look-analysis-v1" });
  const report = await owner.query(api.advisor.latestReport, { key: "owner-key" });
  expect(report?.consultationId).toBe(consultationId);
  expect(report?.analysis.look?.color.season).toBe("winter");
  expect(await other.query(api.advisor.latestReport, { key: "owner-key" })).toBeNull();
});

test("each photo is checked once and keeps its own direction and choice", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" });
  await t.run(async ctx => {
    // The owner once chose men's advice, when the choice still applied to the whole account.
    const userId = await ctx.db.insert("users", { clerkId: "owner", locale: "zh", credits: 0, lookPresentation: "masculine", createdAt: Date.now() });
    await ctx.db.insert("users", { clerkId: "other", locale: "zh", credits: 0, createdAt: Date.now() });
    for (const r2Key of ["old", "new"]) await ctx.db.insert("uploads", { userId, type: "original", r2Key, mimeType: "image/jpeg", size: 100, createdAt: Date.now() });
  });
  const direction = (key: string) => t.run(async ctx => {
    const upload = (await ctx.db.query("uploads").collect()).find(item => item.r2Key === key)!;
    return savedDirection((await ctx.db.get(upload.userId))!, upload);
  });
  expect(await owner.mutation(api.advisor.reserveDirection, { key: "new" })).toEqual({ run: true, direction: null });
  await owner.mutation(api.advisor.recordDirection, { key: "new", direction: "feminine", model: "test", durationMs: 1 });
  expect(await owner.mutation(api.advisor.reserveDirection, { key: "new" })).toEqual({ run: false, direction: "feminine" });
  expect(await direction("new")).toEqual({ chosen: undefined, detected: "feminine" });
  expect((await direction("old")).chosen).toBe("masculine");

  await owner.mutation(api.advisor.setPresentation, { key: "new", presentation: "masculine" });
  expect(await direction("new")).toEqual({ chosen: "masculine", detected: "feminine" });
  await owner.mutation(api.advisor.setPresentation, { key: "old", presentation: "feminine" });
  expect((await direction("new")).chosen).toBe("masculine");

  // A failed check is recorded and not repeated.
  await owner.mutation(api.advisor.reserveDirection, { key: "old" });
  await owner.mutation(api.advisor.recordDirection, { key: "old", model: "test", durationMs: 1 });
  expect(await owner.mutation(api.advisor.reserveDirection, { key: "old" })).toEqual({ run: false, direction: null });
  const usage = await t.run(ctx => ctx.db.query("modelUsage").collect());
  expect(usage.map(row => [row.taskType, row.status])).toEqual([["look_direction", "completed"], ["look_direction", "failed"]]);

  await expect(other.mutation(api.advisor.reserveDirection, { key: "new" })).rejects.toThrow("Upload not found");
  await expect(other.mutation(api.advisor.recordDirection, { key: "new", direction: "unclear", model: "test", durationMs: 1 })).rejects.toThrow("Upload not found");
  await expect(other.mutation(api.advisor.setPresentation, { key: "new", presentation: "feminine" })).rejects.toThrow("Upload not found");
  await expect(t.mutation(api.advisor.setPresentation, { key: "new", presentation: "feminine" })).rejects.toThrow("Unauthenticated");
});

test("report labels are translated into Chinese", () => {
  const zh = translator("zh");
  for (const label of ["Winter", "Colors", "Makeup", "Grooming", "Show men's advice", "Colors that suit you", "Light stubble", "Oval face"]) expect(zh(label)).not.toBe(label);
});

test("report tabs read in order and the last one leads to the try-on step", async () => {
  const { REPORT_TABS, nextReportStep } = await import("../src/lib/look/flow");
  expect(REPORT_TABS.feminine).toEqual(["color", "features", "makeup"]);
  expect(REPORT_TABS.masculine).toEqual(["color", "features", "grooming"]);
  expect(nextReportStep("feminine", "color")).toEqual({ kind: "tab", tab: "features" });
  expect(nextReportStep("feminine", "features")).toEqual({ kind: "tab", tab: "makeup" });
  expect(nextReportStep("feminine", "makeup")).toEqual({ kind: "try-on" });
  expect(nextReportStep("masculine", "features")).toEqual({ kind: "tab", tab: "grooming" });
  expect(nextReportStep("masculine", "grooming")).toEqual({ kind: "try-on" });
});

test("one finished preview completes the flow; the report and combining are not steps", async () => {
  const { journeyState } = await import("../src/lib/look/flow");
  const none = journeyState({ hasPhoto: false, hasResult: false });
  expect(none.current).toBe(1);
  expect(none.unlocked).toEqual({ 1: true, 2: false, 3: false });
  const choosing = journeyState({ hasPhoto: true, hasResult: false });
  expect(choosing.current).toBe(2);
  expect(choosing.unlocked[3]).toBe(false);
  const finished = journeyState({ hasPhoto: true, hasResult: true });
  expect(finished.current).toBe(3);
  expect(finished.done).toEqual({ 1: true, 2: true, 3: false });
});

test("every new look-flow label has a Chinese translation", async () => {
  const zh = (await import("../src/lib/i18n/zh.json")).default as Record<string, string>;
  for (const key of ["Upload a selfie", "Look report", "Try makeup or a hairstyle", "See how to do it", "What would you like to try first?", "No thanks, just makeup", "Combine them (optional)", "See how to do this makeup", "See what to tell your stylist", "Step {current} of 3", "Next: your features", "Next: makeup for you", "Next: grooming advice", "Next: try hairstyles on your photo"]) {
    expect(zh[key], key).toBeTruthy();
  }
});
