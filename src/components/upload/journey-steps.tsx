"use client";

import { Check } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";

import { journeyState, type JourneyStep } from "@/lib/look/flow";

export { journeyState, type JourneyStep };

/** `hairOnly`: this photo is offered hairstyles without makeup. */
export function JourneySteps({ current, unlocked, done, hairOnly, onJump }: ReturnType<typeof journeyState> & { hairOnly: boolean; onJump(step: JourneyStep): void }) {
  const { t } = useI18n();
  const steps: Array<{ step: JourneyStep; label: string }> = [
    { step: 1, label: "Upload a selfie" },
    { step: 2, label: hairOnly ? "Try hairstyles" : "Try makeup or a hairstyle" },
    { step: 3, label: "See how to do it" },
  ];
  const currentLabel = steps.find((item) => item.step === current)?.label ?? "";
  return <nav aria-label={t("Your progress")} className="sticky top-0 z-30 -mx-5 mb-4 border-b border-ink/5 bg-ivory/90 px-5 py-2 backdrop-blur sm:mx-0 sm:rounded-full sm:border sm:border-ink/10 sm:px-2 sm:py-1.5">
    <p className="text-center text-xs font-bold text-ink/60 sm:hidden">{t("Step {current} of 3", { current: String(current) })} · <span className="text-coral">{t(currentLabel)}</span></p>
    <ol className="mt-1.5 grid grid-cols-3 gap-1 sm:mt-0">
      {steps.map(({ step, label }) => {
        const isCurrent = step === current;
        const isDone = done[step];
        return <li key={step}>
          <button type="button" disabled={!unlocked[step]} onClick={() => onJump(step)} aria-current={isCurrent ? "step" : undefined} className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-2 text-xs font-bold transition disabled:cursor-not-allowed sm:text-sm ${isCurrent ? "bg-white text-ink shadow-sm" : unlocked[step] ? "text-ink/55 hover:bg-white/70 hover:text-ink" : "text-ink/25"}`}>
            <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] ${isDone ? "bg-deep-sage text-white" : isCurrent ? "bg-coral text-white" : "bg-ink/10"}`}>{isDone ? <Check className="size-3.5" /> : step}</span>
            <span className="sr-only sm:not-sr-only">{t(label)}</span>
            {isDone && <span className="sr-only">{t("(done)")}</span>}
          </button>
        </li>;
      })}
    </ol>
  </nav>;
}
