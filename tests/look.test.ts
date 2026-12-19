import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { ALL_PALETTE_COLORS, MAKEUP_LOOKS, SEASON_PALETTES, colorSeason, defaultPresentation, normalizeLook, type LookReport } from "../shared/look";
import { buildLookAnalysisPrompt } from "../src/lib/ai/prompts/look-analysis";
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

test("a saved choice overrides the model's default advice set", () => {
  expect(defaultPresentation({ presentation: "masculine" })).toBe("masculine");
  expect(defaultPresentation({ presentation: "unclear" })).toBe("feminine");
  expect(defaultPresentation({ presentation: "masculine" }, "feminine")).toBe("feminine");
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

test("look reports are saved with the owner's photo and the chosen advice set is remembered", async () => {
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
  expect(report?.presentation).toBeNull();
  expect(await other.query(api.advisor.latestReport, { key: "owner-key" })).toBeNull();
  await owner.mutation(api.advisor.setPresentation, { presentation: "feminine" });
  expect((await owner.query(api.advisor.latestReport, { key: "owner-key" }))?.presentation).toBe("feminine");
  expect(await owner.query(api.advisor.presentationMine, {})).toBe("feminine");
  expect(await other.query(api.advisor.presentationMine, {})).toBeNull();
});

test("report labels are translated into Chinese", () => {
  const zh = translator("zh");
  for (const label of ["Winter", "Colors", "Makeup", "Grooming", "Show men's advice", "Colors that suit you", "Light stubble", "Oval face"]) expect(zh(label)).not.toBe(label);
});
