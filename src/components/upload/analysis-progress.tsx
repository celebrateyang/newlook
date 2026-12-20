"use client";

import { useEffect, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

const ANALYSIS_STEPS = [
  { label: "Read your facial features and face shape", after: 0 },
  { label: "Judge your skin coloring and color season", after: 15 },
  { label: "Prepare makeup and hairstyle advice", after: 35 },
] as const;

/**
 * Step 2 while the report is being prepared. The upload line follows the real upload stage; the
 * analysis lines light up on a timer while the request runs, so no percentage is shown.
 */
export function AnalysisProgress({ uploading }: { uploading: boolean }) {
  const { t } = useI18n();
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (uploading) return;
    const start = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [uploading]);
  const analysing = !uploading;
  const activeIndex = analysing ? ANALYSIS_STEPS.reduce((index, step, i) => elapsed >= step.after ? i : index, 0) : -1;
  return <div role="status" aria-live="polite" className="mt-6 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
    <div><ol className="grid gap-2">
      <ProgressLine state={uploading ? "active" : "done"} label={t("Upload your photo privately")} />
      {ANALYSIS_STEPS.map((step, index) => <ProgressLine key={step.label} label={t(step.label)} state={index < activeIndex ? "done" : index === activeIndex ? "active" : "waiting"} />)}
    </ol>
    <p className="mt-3 px-1 text-xs leading-5 text-ink/45">{t("Usually about one minute. Please keep this page open; the report is saved with this selfie.")}</p></div>
    <aside className="rounded-2xl bg-sage/10 p-4 text-sm leading-6 text-ink/65">
      <p className="font-bold text-ink">{t("For a more accurate color result next time")}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">
        <li>{t("Face a window in daylight; avoid warm indoor bulbs")}</li>
        <li>{t("Turn off beauty filters and skip heavy makeup")}</li>
        <li>{t("Look straight at the camera with your hair off your face")}</li>
      </ul>
    </aside>
  </div>;
}

function ProgressLine({ label, state }: { label: string; state: "done" | "active" | "waiting" }) {
  return <li className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${state === "active" ? "bg-coral/10 text-ink" : state === "done" ? "text-ink/60" : "text-ink/30"}`}>
    <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full ${state === "done" ? "bg-deep-sage text-white" : state === "active" ? "bg-coral text-white" : "bg-ink/10"}`}>
      {state === "done" ? <Check className="size-3.5" /> : state === "active" ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
    </span>
    {label}
  </li>;
}
