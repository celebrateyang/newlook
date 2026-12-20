import { v, type Infer } from "convex/values";

/** The priced token usage of one AI call, computed on the server from the provider's response. */
export const modelCostArg = v.optional(v.object({ costUsd: v.number(), inputTokens: v.number(), outputTokens: v.number(), pricingVersion: v.string() }));

/** Fields for a modelUsage row. Out-of-range values are dropped rather than stored. */
export function costFields(cost: Infer<typeof modelCostArg>) {
  if (!cost) return {};
  const sane = (value: number, max: number) => Number.isFinite(value) && value >= 0 && value <= max;
  if (!sane(cost.costUsd, 10) || !sane(cost.inputTokens, 10_000_000) || !sane(cost.outputTokens, 10_000_000) || !cost.pricingVersion || cost.pricingVersion.length > 64) return {};
  return { estimatedCostUsd: cost.costUsd, inputTokens: cost.inputTokens, outputTokens: cost.outputTokens, pricingVersion: cost.pricingVersion };
}
