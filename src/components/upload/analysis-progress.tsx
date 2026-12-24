"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/components/i18n-provider";

const ANALYSIS_STEPS = [
  { label: "Read your facial features and face shape", after: 0 },
  { label: "Judge your skin coloring and color season", after: 15 },
  { label: "Prepare makeup and hairstyle advice", after: 35 },
] as const;

/** One line while the report is being prepared. The labels change on a timer, so no percentage is shown. */
export function AnalysisProgress({ uploading }: { uploading: boolean }) {
  const { t } = useI18n();
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (uploading) return;
    const start = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [uploading]);
  const step = ANALYSIS_STEPS.reduce<(typeof ANALYSIS_STEPS)[number]>((active, item) => elapsed >= item.after ? item : active, ANALYSIS_STEPS[0]);
  return <div role="status" aria-live="polite">
    <p className="text-sm font-bold">{uploading ? t("Upload your photo privately") : t(step.label)}…</p>
    <p className="mt-0.5 text-xs leading-5 text-ink/60">{uploading ? t("This only takes a moment.") : t("About one minute. No need to wait: you can already try looks below.")}</p>
    <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-clay"><span className="generation-progress block h-full w-1/2 rounded-full bg-deep-sage" /></div>
  </div>;
}
