import "server-only";
import { z } from "zod";
import { analysisEnv } from "@/lib/env";
import type { Locale } from "@/lib/i18n/locale";
import { defaultPreferences, type AdvisorPreferences } from "../../../shared/advisor";
import { BEARD_STYLES, MAKEUP_LOOK_SLUGS, PALETTE_COLOR_IDS, normalizeLook, type LookReport } from "../../../shared/look";
import { hairAnalysisJsonSchema, hairAnalysisSchema, outputText, type HairAnalysis } from "./hair-analysis";
import { buildLookAnalysisPrompt } from "./prompts/look-analysis";
import { cleanModelText } from "../../../shared/model-text";
import { textCallCost, type ModelCost } from "../../../shared/ai-pricing";

export type LookAnalysis = HairAnalysis & { look: LookReport };

const str = { type: "string" } as const;
const enumOf = (values: readonly string[]) => ({ type: "string", enum: values });
const object = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });

export const lookJsonSchema = object({
  presentation: enumOf(["feminine", "masculine", "unclear"]),
  photo: object({
    lighting: enumOf(["natural", "warm-cast", "cool-cast", "dim", "harsh", "unclear"]),
    filterSuspected: { type: "boolean" },
    makeup: enumOf(["none", "light", "full", "unclear"]),
    frontal: { type: "boolean" },
  }),
  features: object({
    eyeShape: enumOf(["almond", "round", "monolid", "hooded", "upturned", "downturned", "deep-set", "unclear"]),
    browShape: enumOf(["straight", "soft-arch", "high-arch", "rounded", "sparse", "unclear"]),
    lipShape: enumOf(["full", "thin", "balanced", "wide", "small", "unclear"]),
    proportions: str,
    summary: str,
  }),
  color: object({
    skinDepth: enumOf(["fair", "light", "medium", "tan", "deep", "unclear"]),
    undertone: enumOf(["cool", "warm", "neutral", "unclear"]),
    contrast: enumOf(["high", "medium", "low", "unclear"]),
    season: enumOf(["spring", "summer", "autumn", "winter", "unclear"]),
    seasonConfidence: enumOf(["low", "medium", "high"]),
    reason: str,
    bestColors: { type: "array", minItems: 4, maxItems: 8, items: enumOf(PALETTE_COLOR_IDS) },
    avoidColors: { type: "array", minItems: 2, maxItems: 4, items: enumOf(PALETTE_COLOR_IDS) },
    tip: str,
  }),
  makeup: object({
    recommendations: { type: "array", minItems: 3, maxItems: 3, items: object({ lookSlug: enumOf(MAKEUP_LOOK_SLUGS), reason: str }) },
    tips: object({ base: str, brows: str, eyes: str, cheeks: str, lips: str }),
  }),
  grooming: object({ brows: str, beard: enumOf(BEARD_STYLES), beardReason: str, skincare: str }),
});

const combinedJsonSchema = {
  ...hairAnalysisJsonSchema,
  properties: { ...hairAnalysisJsonSchema.properties, look: lookJsonSchema },
  required: [...hairAnalysisJsonSchema.required, "look"],
};

/** Parses a model response into the hair analysis plus a normalized look report. */
export function parseLookAnalysis(output: unknown): LookAnalysis {
  const raw = cleanModelText(output);
  const hair = hairAnalysisSchema.parse(raw);
  const look = normalizeLook(z.object({ look: z.unknown() }).parse(raw).look);
  return { ...hair, look };
}

/** The analysis and, when OpenAI reports usage for a priced model, what the call cost. A failed parse still throws with the cost attached as `cost`. */
export async function analyzeLookImage(bytes: Uint8Array, mimeType: string, locale: Locale = "en", preferences: AdvisorPreferences = defaultPreferences): Promise<{ analysis: LookAnalysis; cost?: ModelCost }> {
  const env = analysisEnv();
  const imageUrl = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: AbortSignal.timeout(110_000),
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OPENAI_ANALYSIS_MODEL,
      store: false,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: buildLookAnalysisPrompt(locale, preferences) },
          { type: "input_image", image_url: imageUrl, detail: "high" },
        ],
      }],
      text: { format: { type: "json_schema", name: "look_analysis", strict: true, schema: combinedJsonSchema } },
    }),
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
    throw new Error(message.success ? message.data.error.message : `OpenAI request failed (${response.status})`);
  }
  // The call is billed once OpenAI answers, even if its answer cannot be used.
  const cost = textCallCost(env.OPENAI_ANALYSIS_MODEL, (payload as { usage?: unknown } | null)?.usage);
  try {
    const text = outputText(payload);
    if (!text) throw new Error("OpenAI returned no analysis text");
    return { analysis: parseLookAnalysis(JSON.parse(text)), cost };
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { cost });
  }
}
