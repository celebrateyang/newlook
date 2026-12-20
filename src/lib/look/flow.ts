import type { Presentation } from "../../../shared/look";

/** Upload → look report → try-on. See docs/look-flow-redesign.md. */
export type JourneyStep = 1 | 2 | 3;
export type ReportTab = "color" | "features" | "makeup" | "grooming";

/** The report is for reading; trying hairstyles (and later makeup) is the separate step 3. */
export const REPORT_TABS: Record<Presentation, ReportTab[]> = {
  feminine: ["color", "features", "makeup"],
  masculine: ["color", "features", "grooming"],
};

/** What the button at the bottom of a report tab leads to: the next tab, or step 3 after the last one. */
export function nextReportStep(presentation: Presentation, tab: ReportTab): { kind: "tab"; tab: ReportTab } | { kind: "try-on" } {
  const tabs = REPORT_TABS[presentation];
  const next = tabs[tabs.indexOf(tab) + 1];
  return next ? { kind: "tab", tab: next } : { kind: "try-on" };
}

/** Where the user is in the journey, and which steps can be opened from the steps bar. */
export function journeyState({ hasPhoto, hasReport, tryOnOpen, hasResult, atTryOn }: { hasPhoto: boolean; hasReport: boolean; tryOnOpen: boolean; hasResult: boolean; atTryOn: boolean }) {
  const current: JourneyStep = !hasPhoto ? 1 : tryOnOpen && atTryOn ? 3 : 2;
  return {
    current,
    unlocked: { 1: true, 2: hasPhoto, 3: hasPhoto && tryOnOpen } as Record<JourneyStep, boolean>,
    done: { 1: hasPhoto, 2: hasReport, 3: hasResult } as Record<JourneyStep, boolean>,
  };
}
