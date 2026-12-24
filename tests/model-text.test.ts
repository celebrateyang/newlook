import { expect, test, vi } from "vitest";
import { readAdvisorSnapshot, defaultPreferences } from "../shared/advisor";
import { stripJsonTail } from "../shared/model-text";
import { parseLookAnalysis } from "../src/lib/ai/look-analysis";

vi.mock("server-only", () => ({}));

const CLEAN = "暖眼影搭配自然玫瑰色唇，适合通勤环境，提升专业感。";
const LEAKED = `${CLEAN}}],`;

const analysis = (reason: string) => ({
  faceShape: "oval", confidence: 0.6, faceSummary: "Visible cues only", hairLength: "short", hairDensity: "medium", texture: "straight", thickness: "medium", hairline: "average", crownVolume: "balanced",
  recommendations: ["textured-crop", "french-crop", "buzz-cut"].map(styleSlug => ({ styleSlug, name: styleSlug, reason, maintenance: "low" })), disclaimer: "Photo cues can be wrong",
  look: {
    presentation: "feminine", photo: { lighting: "natural", filterSuspected: false, makeup: "none", frontal: true },
    features: { eyeShape: "almond", browShape: "straight", lipShape: "balanced", proportions: "Balanced", summary: "Soft" },
    color: { skinDepth: "light", undertone: "cool", contrast: "high", season: "winter", seasonConfidence: "high", reason: "Cool", bestColors: ["winter-navy", "winter-true-red", "winter-emerald", "winter-black"], avoidColors: ["autumn-mustard"], tip: "Wear navy" },
    makeup: { recommendations: ["barely-there", "retro-hong-kong", "bold-party"].map(lookSlug => ({ lookSlug, reason })), tips: { base: "Sheer", brows: "Fill", eyes: "Thin", cheeks: "Pink", lips: "Red" } },
    grooming: { brows: "Tidy", beard: "keep-current", beardReason: "Fine", skincare: "Moisturise" },
  },
});

test("removes JSON punctuation leaked at the end of a text", () => {
  expect(stripJsonTail(LEAKED)).toBe(CLEAN);
  for (const tail of ["}", "]", '"}]', '"}],', '"\n}\n]', '", }]}']) expect(stripJsonTail(`Suits you.${tail}`)).toBe("Suits you.");
  expect(stripJsonTail("Warm [rose] tones [soft]}]")).toBe("Warm [rose] tones [soft]");
  expect(stripJsonTail('Try a "soft glam"}]')).toBe('Try a "soft glam"');
});

test("leaves ordinary text alone", () => {
  for (const text of [CLEAN, "Rose [or coral]", "{soft}", 'Called "no makeup"', "Base, brows,", "a ] b", "", "}]"]) expect(stripJsonTail(text)).toBe(text);
});

test("new and already saved reports both lose the leaked tail", () => {
  const parsed = parseLookAnalysis(analysis(LEAKED));
  const saved = readAdvisorSnapshot(JSON.stringify(analysis(LEAKED)), JSON.stringify(defaultPreferences))!.analysis;
  for (const result of [parsed, saved]) {
    expect(result.recommendations.map(item => item.reason)).toEqual([CLEAN, CLEAN, CLEAN]);
    expect(result.look!.makeup.recommendations.map(item => item.reason)).toEqual([CLEAN, CLEAN, CLEAN]);
  }
});
