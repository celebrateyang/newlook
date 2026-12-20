"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowLeft, ArrowLeftRight, Eye, EyeOff, ImageUp, Minimize2 } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { reportHighlights } from "@/components/look-report";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import type { Presentation } from "../../../shared/look";

/** Top of step 2: the user's own photo as a thumbnail, report highlights and photo actions. */
export function ReportHeader({ preview, analysis, presentation, photosVisible, busy, onTogglePhotos, onUploadNew, onRestore, onPresentationChange }: {
  preview: string;
  analysis?: LookAnalysis;
  presentation: Presentation;
  photosVisible: boolean;
  busy: boolean;
  onTogglePhotos(): void;
  onUploadNew(): void;
  onRestore?(): void;
  onPresentationChange(next: Presentation): void;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const highlights = analysis ? reportHighlights(analysis) : undefined;
  const other: Presentation = presentation === "feminine" ? "masculine" : "feminine";
  const blur = photosVisible ? "" : "scale-110 blur-xl";
  return <div>
    <div className="flex gap-4 sm:gap-5">
      <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} aria-label={expanded ? t("Show a smaller photo") : t("Enlarge your selfie")} className="relative h-20 w-16 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl bg-ink/[.06] sm:h-[120px] sm:w-24">
        <Image src={preview} alt={t("Original selfie")} fill sizes="96px" className={`object-cover object-top transition ${blur}`} unoptimized />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("Your look report")}</p>
            <h2 className="mt-1 font-display text-2xl leading-tight tracking-tight sm:text-3xl">{analysis ? t("What suits you, from one selfie") : busy ? t("Analysing your selfie") : t("Get your look report")}</h2>
          </div>
          {analysis && <button type="button" onClick={() => onPresentationChange(other)} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-ink/15 px-3.5 py-2 text-xs font-bold text-ink/60 transition hover:border-coral hover:text-coral">
            <ArrowLeftRight className="size-3.5" /> {other === "masculine" ? t("Show men's advice") : t("Show women's advice")}
          </button>}
        </div>
        {highlights && <>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-bold">{highlights.chips.map((chip, index) => <span key={chip} className={`rounded-full px-3 py-1.5 ${index === 0 ? "bg-coral/10 text-coral" : "bg-clay/60 text-ink/60"}`}>{t(chip)}</span>)}</div>
          <p className="mt-2 hidden text-sm leading-6 text-ink/55 sm:block">{t(highlights.summary)}</p>
        </>}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs font-bold text-ink/50">
          <button type="button" onClick={onUploadNew} disabled={busy} className="inline-flex min-h-8 items-center gap-1.5 text-coral transition-colors hover:text-ink disabled:opacity-50"><ImageUp className="size-3.5" /> {t("Upload a new selfie")}</button>
          {onRestore && <button type="button" onClick={onRestore} disabled={busy} className="inline-flex min-h-8 items-center gap-1.5 transition-colors hover:text-ink disabled:opacity-50"><ArrowLeft className="size-3.5" /> {t("Back to saved look")}</button>}
          <button type="button" onClick={onTogglePhotos} className="inline-flex min-h-8 items-center gap-1.5 transition-colors hover:text-ink">{photosVisible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {photosVisible ? t("Hide photos") : t("Reveal photos")}</button>
        </div>
      </div>
    </div>
    {expanded && <div className="relative mt-4 overflow-hidden rounded-2xl bg-ink/[.06]">
      <Image src={preview} alt={t("Original selfie")} width={800} height={1000} className={`mx-auto max-h-[70vh] w-auto object-contain transition ${blur}`} unoptimized />
      <button type="button" onClick={() => setExpanded(false)} className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 text-xs font-bold shadow-sm"><Minimize2 className="size-3.5" /> {t("Show a smaller photo")}</button>
    </div>}
  </div>;
}
