import type { Locale } from "../../i18n/locale";
import { defaultPreferences, type AdvisorPreferences } from "../../../../shared/advisor";
import { BEARD_STYLES, MAKEUP_LOOKS, SEASONS, SEASON_PALETTES } from "../../../../shared/look";
import { buildHairAnalysisPrompt } from "./hair-analysis";

export const LOOK_ANALYSIS_PROMPT_VERSION = "look-analysis-v1";

/**
 * One request returns the hair analysis plus the look report (features, color season, makeup and grooming).
 * The hair instructions are reused unchanged so existing feasibility rules keep working.
 */
export function buildLookAnalysisPrompt(locale: Locale, preferences: AdvisorPreferences = defaultPreferences) {
  const language = locale === "zh" ? "Simplified Chinese" : "English";
  const palettes = SEASONS.map(season => `${season}: ${SEASON_PALETTES[season].map(color => `${color.id} (${color.name})`).join(", ")}`).join("\n");
  const looks = MAKEUP_LOOKS.map(look => `${look.slug}: ${look.name} — ${look.summary} Default colors suit: ${look.seasons.join("/")}.`).join("\n");
  const look = `Also return the "look" object, a personal styling report based only on what is visible in this photo.

presentation: choose which advice set to show first, "feminine" (makeup-led) or "masculine" (grooming-led), from visible styling cues such as hair, makeup and grooming. This only selects default content; it is not a judgement of gender identity. Use "unclear" when the cues are mixed or not visible.

photo: describe the photo conditions honestly. lighting is "natural" only for even, neutral light; use warm-cast or cool-cast when the white balance is tinted, dim for underexposed and harsh for strong direct light or flash. filterSuspected is true when skin looks airbrushed, unnaturally smooth or the face looks reshaped. makeup describes visible makeup. frontal is false for a strongly turned head or partly covered face.

features: eye, brow and lip shapes as visible. proportions is one or two sentences about visible facial thirds and width-to-length balance, without numbers or measurements. summary is two or three sentences on how the features can guide makeup, brows and hair.

color: skinDepth and undertone describe visible skin only for color matching; do not infer ethnicity. contrast is the visible difference between hair, eyes and skin. Choose one season using the four-season method, or "unclear" if the photo cannot support a judgement. seasonConfidence must be "low" when the lighting is not natural, a filter is suspected, heavy makeup is visible or the face is not frontal. reason explains the cues in one or two sentences and says when the photo limits the judgement. bestColors: 6 to 8 color ids from the chosen season's palette only. avoidColors: 3 or 4 color ids from other seasons that would look least harmonious. tip: one practical sentence on using these colors in clothing and makeup. Only use these ids:
${palettes}

makeup: recommend exactly three different looks from this library, ranked by fit with the visible features and season, each with a short reason. Give tips for base, brows, eyes, cheeks and lips adapted to these features; name product categories, color families and finishes (for example "a warm rosewood matte lip"), never brands, shade numbers or prices. Write them for whoever wants to try makeup, regardless of presentation.
${looks}

grooming: practical grooming advice that also suits people who do not wear makeup. brows: how to tidy or shape the brows for this face. beard: one of ${BEARD_STYLES.join(", ")}; use "keep-current" when no facial hair is visible or when growing a beard would not be a clear improvement, and "clean-shaven" is always acceptable. beardReason: one sentence. skincare: one sentence of basic, non-medical advice based on visible shine or dryness only; do not diagnose skin conditions.

Do not score attractiveness, compare the person with celebrities or other people, or promise any outcome. Write all free-text fields in ${language}. Keep enum values, color ids and look slugs exactly as specified.`;
  return `${buildHairAnalysisPrompt(locale, preferences)}\n\n${look}`;
}
