"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowLeft, ArrowLeftRight, ChevronDown, Eye, EyeOff, ImageUp, Minimize2, Sparkles } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { reportHighlights } from "@/components/look-report";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import type { Presentation } from "../../../shared/look";
import { AnalysisProgress } from "./analysis-progress";

/** The report as one line: the user's photo, what the analysis found, and photo actions. The full report opens underneath. */
export function ReportHeader({ preview, analysis, presentation, photosVisible, busy, uploading, analyzing, failed, recommends, open, controls, onToggleOpen, onAnalyze, onTogglePhotos, onUploadNew, onRestore, onPresentationChange }: {
  preview: string;
  analysis?: LookAnalysis;
  /** Undefined until something has decided which options suit this photo. */
  presentation?: Presentation;
  photosVisible: boolean;
  busy: boolean;
  uploading: boolean;
  analyzing: boolean;
  failed: boolean;
  /** The looks shown below come from this report. */
  recommends: boolean;
  open: boolean;
  /** Id of the element the "full report" button opens. */
  controls: string;
  onToggleOpen(): void;
  onAnalyze(): void;
  onTogglePhotos(): void;
  onUploadNew(): void;
  onRestore?(): void;
  onPresentationChange(next: Presentation): void;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const other: Presentation = presentation === "masculine" ? "feminine" : "masculine";
  const blur = photosVisible ? "" : "scale-110 blur-xl";
  const action = "inline-flex min-h-11 items-center gap-1.5 transition-colors hover:text-ink disabled:opacity-50 sm:min-h-9";
  return <div>
    <div className="flex flex-col gap-x-6 gap-y-1 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} aria-label={expanded ? t("Show a smaller photo") : t("Enlarge your selfie")} className="relative size-14 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-ink/[.06]">
          <Image src={preview} alt={t("Original selfie")} fill sizes="56px" className={`object-cover object-top transition ${blur}`} unoptimized />
        </button>
        <div className="min-w-0 flex-1">
          {uploading || analyzing ? <AnalysisProgress uploading={uploading} />
            : analysis ? <>
              <p className="text-sm font-bold sm:text-base">{reportHighlights(analysis).chips.map((chip) => t(chip)).join(" · ")}</p>
              {recommends && <p className="mt-0.5 text-xs leading-5 text-ink/60">{t("The recommendations below are based on this report.")}</p>}
            </>
            : <>
              <p className="text-sm font-bold">{failed ? t("The analysis did not finish") : t("No look report for this selfie yet")}</p>
              <p className="mt-0.5 text-xs leading-5 text-ink/60">{t("You can still try looks. The report adds your colors and personal recommendations.")}</p>
            </>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 text-xs font-bold text-ink/60">
        {analysis && <button type="button" onClick={onToggleOpen} aria-expanded={open} aria-controls={controls} className={`${action} text-coral`}><ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} /> {open ? t("Close the report") : t("See the full report")}</button>}
        {!analysis && !busy && !analyzing && <button type="button" onClick={onAnalyze} className={`${action} text-coral`}><Sparkles className="size-3.5" /> {failed ? t("Try the analysis again") : t("Analyze my selfie")}</button>}
        {presentation && <button type="button" onClick={() => onPresentationChange(other)} disabled={busy} className={action}><ArrowLeftRight className="size-3.5" /> {other === "masculine" ? t("Show men's advice") : t("Show women's advice")}</button>}
        <button type="button" onClick={onUploadNew} disabled={busy} className={action}><ImageUp className="size-3.5" /> {t("Change selfie")}</button>
        {onRestore && <button type="button" onClick={onRestore} disabled={busy} className={action}><ArrowLeft className="size-3.5" /> {t("Back to saved look")}</button>}
        <button type="button" onClick={onTogglePhotos} className={action}>{photosVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {photosVisible ? t("Hide photos") : t("Reveal photos")}</button>
      </div>
    </div>
    {expanded && <div className="relative mt-4 overflow-hidden rounded-2xl bg-ink/[.06]">
      <Image src={preview} alt={t("Original selfie")} width={800} height={1000} className={`mx-auto max-h-[70vh] w-auto object-contain transition ${blur}`} unoptimized />
      <button type="button" onClick={() => setExpanded(false)} className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 text-xs font-bold shadow-sm"><Minimize2 className="size-3.5" /> {t("Show a smaller photo")}</button>
    </div>}
  </div>;
}
