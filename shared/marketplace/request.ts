import { z } from "zod";
import { resolveRegion } from "../regions";
import { validPrice } from "./rules";

export const requestInputSchema = z.object({
  title: z.string().trim().min(5).max(60),
  region: z.object({ provinceCode: z.string(), cityCode: z.string(), districtCode: z.string() }),
  services: z.array(z.enum(["cut", "perm", "color", "consultation"])).min(1).max(4).refine(items => new Set(items).size === items.length),
  description: z.string().trim().min(20).max(1000),
  currentLength: z.string().trim().min(1).max(80),
  unacceptableChanges: z.string().trim().min(1).max(300),
  availability: z.array(z.object({ start: z.number().int().safe(), end: z.number().int().safe() })).min(1).max(10),
  budget: z.object({ type: z.enum(["fixed", "range"]), minFen: z.number(), maxFen: z.number() }).optional(),
  dailyStylingMinutes: z.number().int().min(0).max(240).optional(),
  adjacentAllowed: z.boolean(),
}).superRefine((data, ctx) => {
  if (!resolveRegion(data.region)) ctx.addIssue({ code: "custom", path: ["region"], message: "INVALID_REGION" });
  if (data.budget && !validPrice(data.budget.minFen, data.budget.maxFen, data.budget.type)) ctx.addIssue({ code: "custom", path: ["budget"], message: "INVALID_BUDGET" });
  // A limited warning for common contact formats; it cannot detect all contacts.
  if (/(?:1[3-9]\d{9}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/.test([data.title, data.description, data.currentLength, data.unacceptableChanges].join(" "))) ctx.addIssue({ code: "custom", path: ["description"], message: "CONTACT_IN_TEXT" });
});

export function validAvailability(intervals: { start: number; end: number }[], now: number): boolean {
  return intervals.every(({ start, end }) => Number.isSafeInteger(start) && Number.isSafeInteger(end) && start > now && start < end && end <= now + 30 * 86400_000);
}
