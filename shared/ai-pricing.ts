// OpenAI standard (non-batch) prices in US$ per 1M tokens.
// Source: https://developers.openai.com/api/docs/pricing and the model pages, checked 2026-12-20.
// When OpenAI changes a price, update the table and bump AI_PRICING_VERSION; every usage row keeps
// the version it was priced with.
export const AI_PRICING_VERSION = "openai-2026-12-20";

const IMAGE_MODEL_PRICES: Record<string, { textInput: number; imageInput: number; imageOutput: number }> = {
  // Text output is not billed for image models.
  "gpt-image-2.5-sunburst": { textInput: 5, imageInput: 8, imageOutput: 30 },
};
const TEXT_MODEL_PRICES: Record<string, { input: number; cachedInput: number; output: number }> = {
  "gpt-4.1-mini": { input: 0.4, cachedInput: 0.1, output: 1.6 },
};

export type ModelCost = { costUsd: number; inputTokens: number; outputTokens: number; pricingVersion: string };

/** Matches a model name or one of its dated snapshots, such as gpt-4.1-mini-2025-04-14. */
function priceFor<T>(table: Record<string, T>, model: string): T | undefined {
  if (table[model]) return table[model];
  const base = model.replace(/-\d{4}-\d{2}-\d{2}$/, "");
  return table[base];
}

const count = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const round = (usd: number) => Math.round(usd * 1e6) / 1e6;

/** Cost of one Images API call from its `usage` object; undefined when the model is unpriced or usage is missing. */
export function imageCallCost(model: string, usage: unknown): ModelCost | undefined {
  const price = priceFor(IMAGE_MODEL_PRICES, model), data = record(usage);
  const inputTokens = count(data.input_tokens), outputTokens = count(data.output_tokens);
  if (!price || inputTokens === undefined || outputTokens === undefined) return undefined;
  const input = record(data.input_tokens_details), output = record(data.output_tokens_details);
  // Without a breakdown, price everything at the image rate, which is the higher one.
  const textIn = count(input.text_tokens) ?? 0, imageIn = count(input.image_tokens) ?? inputTokens - textIn;
  const imageOut = count(output.image_tokens) ?? outputTokens;
  const costUsd = (textIn * price.textInput + imageIn * price.imageInput + imageOut * price.imageOutput) / 1e6;
  return { costUsd: round(costUsd), inputTokens, outputTokens, pricingVersion: AI_PRICING_VERSION };
}

/** Cost of one Responses API call from its `usage` object; undefined when the model is unpriced or usage is missing. */
export function textCallCost(model: string, usage: unknown): ModelCost | undefined {
  const price = priceFor(TEXT_MODEL_PRICES, model), data = record(usage);
  const inputTokens = count(data.input_tokens), outputTokens = count(data.output_tokens);
  if (!price || inputTokens === undefined || outputTokens === undefined) return undefined;
  const cached = Math.min(count(record(data.input_tokens_details).cached_tokens) ?? 0, inputTokens);
  const costUsd = ((inputTokens - cached) * price.input + cached * price.cachedInput + outputTokens * price.output) / 1e6;
  return { costUsd: round(costUsd), inputTokens, outputTokens, pricingVersion: AI_PRICING_VERSION };
}
