import type { Presentation } from "../../../shared/look";

/** Upload → try makeup or a hairstyle → how to do it. The report is optional reading. See docs/try-first-flow.md. */
export type JourneyStep = 1 | 2 | 3;
export type ReportTab = "color" | "features" | "makeup" | "grooming";

/** Tabs of the full report, which opens from the one-line summary. */
export const REPORT_TABS: Record<Presentation, ReportTab[]> = {
  feminine: ["color", "features", "makeup"],
  masculine: ["color", "features", "grooming"],
};

/** What the button at the bottom of a report tab leads to: the next tab, or the try-on board after the last one. */
export function nextReportStep(presentation: Presentation, tab: ReportTab): { kind: "tab"; tab: ReportTab } | { kind: "try-on" } {
  const tabs = REPORT_TABS[presentation];
  const next = tabs[tabs.indexOf(tab) + 1];
  return next ? { kind: "tab", tab: next } : { kind: "try-on" };
}

/** Where the user is in the journey. One finished preview of any kind is enough for step 3; combining is optional. */
export function journeyState({ hasPhoto, hasResult }: { hasPhoto: boolean; hasResult: boolean }) {
  const current: JourneyStep = !hasPhoto ? 1 : hasResult ? 3 : 2;
  return {
    current,
    unlocked: { 1: true, 2: hasPhoto, 3: hasPhoto && hasResult } as Record<JourneyStep, boolean>,
    done: { 1: hasPhoto, 2: hasPhoto && hasResult, 3: false } as Record<JourneyStep, boolean>,
  };
}
