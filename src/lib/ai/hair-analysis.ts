import "server-only";
import { z } from "zod";
import { cleanModelText } from "../../../shared/model-text";
import { analysisEnv } from "@/lib/env";
import { buildHairAnalysisPrompt } from "./prompts/hair-analysis";
import type { Locale } from "@/lib/i18n/locale";
import { defaultPreferences, type AdvisorPreferences } from "../../../shared/advisor";

const hairstyleSlugs = [
  "soft-layered-cut",
  "french-bob",
  "curtain-bangs",
  "blunt-bob",
  "long-bob",
  "italian-bob",
  "pixie-cut",
  "butterfly-cut",
  "bixie-cut",
  "wolf-cut",
  "shag-cut",
  "hime-cut",
  "collarbone-cut",
  "shoulder-length-layers",
  "wispy-bangs",
  "textured-crop",
  "side-part-taper",
  "short-quiff",
  "buzz-cut",
  "crew-cut",
  "french-crop",
  "caesar-cut",
  "ivy-league",
  "undercut",
  "two-block",
  "curtains",
  "middle-part",
  "comb-over-taper",
  "modern-mullet",
  "faux-hawk",
  "wavy-undercut",
  "beach-waves",
  "loose-curls",
  "defined-curls",
  "coily-afro",
  "wet-look-waves",
  "sleek-ponytail",
  "high-bun",
  "low-chignon",
  "crown-braid",
  "box-braids",
  "curly-fringe",
  "textured-pompadour",
  "natural-afro",
  "curly-taper",
  "man-bun",
  "slick-back",
  "cornrows",
  "male-box-braids",
  "locs",
] as const;

export const hairAnalysisSchema = z.object({
  faceShape: z.enum(["oval", "round", "square", "heart", "diamond", "oblong", "unclear"]),
  confidence: z.number().min(0).max(1),
  faceSummary: z.string().min(1),
  hairLength: z.enum(["very short", "short", "medium", "long", "very long", "unclear"]),
  hairDensity: z.enum(["low", "medium", "high", "unclear"]),
  texture: z.enum(["straight", "wavy", "curly", "coily", "unclear"]),
  thickness: z.enum(["fine", "medium", "coarse", "unclear"]),
  hairline: z.enum(["low", "average", "high", "receding", "unclear"]),
  crownVolume: z.enum(["flat", "balanced", "voluminous", "unclear"]),
  recommendations: z.array(z.object({
    styleSlug: z.enum(hairstyleSlugs),
    name: z.string().min(1),
    reason: z.string().min(1),
    maintenance: z.enum(["low", "medium", "high"]),
  })).min(3).max(3),
  disclaimer: z.string().min(1),
});

export type HairAnalysis = z.infer<typeof hairAnalysisSchema>;

export const hairAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    faceShape: { type: "string", enum: ["oval", "round", "square", "heart", "diamond", "oblong", "unclear"] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    faceSummary: { type: "string" },
    hairLength: { type: "string", enum: ["very short", "short", "medium", "long", "very long", "unclear"] },
    hairDensity: { type: "string", enum: ["low", "medium", "high", "unclear"] },
    texture: { type: "string", enum: ["straight", "wavy", "curly", "coily", "unclear"] },
    thickness: { type: "string", enum: ["fine", "medium", "coarse", "unclear"] },
    hairline: { type: "string", enum: ["low", "average", "high", "receding", "unclear"] },
    crownVolume: { type: "string", enum: ["flat", "balanced", "voluminous", "unclear"] },
    recommendations: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          styleSlug: { type: "string", enum: hairstyleSlugs },
          name: { type: "string" },
          reason: { type: "string" },
          maintenance: { type: "string", enum: ["low", "medium", "high"] },
        },
        required: ["styleSlug", "name", "reason", "maintenance"],
      },
    },
    disclaimer: { type: "string" },
  },
  required: ["faceShape", "confidence", "faceSummary", "hairLength", "hairDensity", "texture", "thickness", "hairline", "crownVolume", "recommendations", "disclaimer"],
} as const;

export function outputText(payload: unknown) {
  const parsed = z.object({
    output: z.array(z.object({
      content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
    })).optional(),
  }).safeParse(payload);
  if (!parsed.success) return undefined;
  return parsed.data.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text;
}

export async function analyzeHairImage(bytes: Uint8Array, mimeType: string, locale: Locale = "en", preferences: AdvisorPreferences = defaultPreferences): Promise<HairAnalysis> {
  const env = analysisEnv();
  const imageUrl = `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: AbortSignal.timeout(90_000),
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OPENAI_ANALYSIS_MODEL,
      store: false,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: buildHairAnalysisPrompt(locale, preferences) },
          { type: "input_image", image_url: imageUrl, detail: "high" },
        ],
      }],
      text: { format: { type: "json_schema", name: "hair_analysis", strict: true, schema: hairAnalysisJsonSchema } },
    }),
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ error: z.object({ message: z.string() }) }).safeParse(payload);
    throw new Error(message.success ? message.data.error.message : `OpenAI request failed (${response.status})`);
  }
  const text = outputText(payload);
  if (!text) throw new Error("OpenAI returned no analysis text");
  return hairAnalysisSchema.parse(cleanModelText(JSON.parse(text)));
}
