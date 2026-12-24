import "server-only";
import sharp from "sharp";
import { z } from "zod";
import { analysisEnv } from "@/lib/env";
import { LOOK_DIRECTIONS, type LookDirection } from "../../../shared/look";
import { textCallCost, type ModelCost } from "../../../shared/ai-pricing";
import { outputText } from "./hair-analysis";
import { buildLookDirectionPrompt } from "./prompts/look-direction";

const directionSchema = z.object({ presentation: z.enum(LOOK_DIRECTIONS) });

/** Reads only the advice direction from a small copy of the selfie, so the try-on options can appear before the full report. */
export async function detectLookDirection(bytes: Uint8Array): Promise<{ direction: LookDirection; cost?: ModelCost }> {
  const env = analysisEnv();
  const small = await sharp(bytes).rotate().resize(512, 512, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.OPENAI_ANALYSIS_MODEL,
      store: false,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: buildLookDirectionPrompt() },
          { type: "input_image", image_url: `data:image/jpeg;base64,${small.toString("base64")}`, detail: "low" },
        ],
      }],
      text: { format: { type: "json_schema", name: "look_direction", strict: true, schema: { type: "object", additionalProperties: false, properties: { presentation: { type: "string", enum: LOOK_DIRECTIONS } }, required: ["presentation"] } } },
    }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`OpenAI direction check failed (${response.status})`);
  // The call is billed once OpenAI answers, even if its answer cannot be used.
  const cost = textCallCost(env.OPENAI_ANALYSIS_MODEL, (payload as { usage?: unknown } | null)?.usage);
  try {
    return { direction: directionSchema.parse(JSON.parse(outputText(payload) ?? "")).presentation, cost };
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { cost });
  }
}
