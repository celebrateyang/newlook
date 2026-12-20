"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowRight, Palette, ScanFace, Sparkles, UserRound } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import { makeupLook, paletteColor, photoLimitsColor, type MakeupLookSlug, type Presentation } from "../../shared/look";

import { nextReportStep, REPORT_TABS, type ReportTab } from "@/lib/look/flow";

export type { ReportTab };
type Tab = ReportTab;

const NEXT_TAB_LABELS: Record<Tab, string> = {
  color: "Next: your colors",
  features: "Next: your features",
  makeup: "Next: makeup for you",
  grooming: "Next: grooming advice",
};
const TRY_ON_LABEL: Record<Presentation, string> = { feminine: "Next: try makeup on your photo", masculine: "Next: try hairstyles on your photo" };

const SEASON_LABELS = { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter", unclear: "Season unclear" } as const;
const SEASON_COPY = {
  spring: "Warm, light and clear colors bring out your natural glow.",
  summer: "Cool, soft and gently muted colors look most harmonious on you.",
  autumn: "Warm, deep and earthy colors suit your natural coloring.",
  winter: "Cool, clear and high-contrast colors make your features stand out.",
  unclear: "This photo is not enough for a reliable season. Retake it in natural light to get one.",
} as const;
const VALUE_LABELS: Record<string, string> = {
  almond: "Almond eyes", round: "Round eyes", monolid: "Monolid", hooded: "Hooded eyes", upturned: "Upturned eyes", downturned: "Downturned eyes", "deep-set": "Deep-set eyes",
  straight: "Straight brows", "soft-arch": "Soft arch", "high-arch": "High arch", rounded: "Rounded brows", sparse: "Sparse brows",
  full: "Full lips", thin: "Thin lips", balanced: "Balanced lips", wide: "Wide lips", small: "Small lips",
  fair: "Fair", light: "Light", medium: "Medium", tan: "Tan", deep: "Deep",
  cool: "Cool undertone", warm: "Warm undertone", neutral: "Neutral undertone",
  high: "High contrast", low: "Low contrast",
  unclear: "Unclear",
  "clean-shaven": "Clean-shaven", "light-stubble": "Light stubble", "short-boxed": "Short boxed beard", goatee: "Goatee", "full-beard": "Full beard", "keep-current": "Keep your current style",
};
const FACE_LABELS: Record<string, string> = { oval: "Oval face", round: "Round face", square: "Square face", heart: "Heart-shaped face", diamond: "Diamond face", oblong: "Oblong face", unclear: "Face shape unclear" };
const CONFIDENCE_LABELS = { low: "Low confidence", medium: "Medium confidence", high: "High confidence" } as const;
const SKIN_DEPTH_LABEL = "Skin depth";

export function LookReport({ analysis, presentation, tab, onTabChange, onTryOn, onTryMakeup, tryOnBusy }: { analysis: LookAnalysis; presentation: Presentation; tab?: ReportTab; onTabChange(tab: ReportTab): void; onTryOn(): void; onTryMakeup(slug: MakeupLookSlug): void; tryOnBusy: boolean }) {
  const { t } = useI18n();
  const tabs = REPORT_TABS[presentation];
  const current = tab && tabs.includes(tab) ? tab : tabs[0];
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const baseId = useId();
  const labels: Record<Tab, string> = { color: t("Colors"), features: t("Features"), makeup: t("Makeup"), grooming: t("Grooming") };
  const icons: Record<Tab, ReactNode> = { color: <Palette className="size-4" />, features: <ScanFace className="size-4" />, makeup: <Sparkles className="size-4" />, grooming: <UserRound className="size-4" /> };

  function select(next: Tab, focus = false) {
    onTabChange(next);
    if (focus) requestAnimationFrame(() => tabRefs.current[next]?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.indexOf(current);
    const next = event.key === "ArrowRight" ? tabs[(index + 1) % tabs.length] : event.key === "ArrowLeft" ? tabs[(index - 1 + tabs.length) % tabs.length] : event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[tabs.length - 1] : undefined;
    if (!next) return;
    event.preventDefault();
    select(next, true);
  }

  const next = nextReportStep(presentation, current);
  return <div className="mt-6">
    <div role="tablist" aria-label={t("Look report sections")} className="grid gap-1 rounded-2xl bg-clay/55 p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map((item, index) => <button key={item} ref={element => { tabRefs.current[item] = element; }} type="button" role="tab" id={`${baseId}-tab-${item}`} aria-controls={`${baseId}-panel-${item}`} aria-selected={current === item} tabIndex={current === item ? 0 : -1} onKeyDown={onKeyDown} onClick={() => select(item)} className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-bold transition sm:text-sm ${current === item ? "bg-white text-coral shadow-sm" : "text-ink/50 hover:bg-white/60 hover:text-ink"}`}>
        <span aria-hidden="true" className="font-mono text-[10px] opacity-60">{index + 1}</span><span className="hidden sm:inline">{icons[item]}</span>{labels[item]}
      </button>)}
    </div>

    {tabs.map(panel => <div key={panel} role="tabpanel" id={`${baseId}-panel-${panel}`} aria-labelledby={`${baseId}-tab-${panel}`} hidden={current !== panel} tabIndex={0} className="mt-5 focus-visible:outline-none">
      {current === panel && (panel === "color" ? <ColorPanel analysis={analysis} /> : panel === "features" ? <FeaturesPanel analysis={analysis} /> : panel === "makeup" ? <MakeupPanel analysis={analysis} onTryOn={onTryOn} onTryMakeup={onTryMakeup} busy={tryOnBusy} /> : <GroomingPanel analysis={analysis} />)}
    </div>)}

    <div className="mt-6 flex flex-col items-stretch gap-3 border-t border-ink/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs leading-5 text-ink/40 sm:max-w-xl">{t("Based only on what is visible in this photo. Lighting, filters and makeup can change the result; it is styling guidance, not a professional diagnosis.")}</p>
      {next.kind === "tab"
        ? <button type="button" onClick={() => select(next.tab, true)} className="button-primary shrink-0">{t(NEXT_TAB_LABELS[next.tab])} <ArrowRight className="size-4" /></button>
        : <button type="button" onClick={onTryOn} className="button-primary shrink-0">{t(TRY_ON_LABEL[presentation])} <ArrowDown className="size-4" /></button>}
    </div>
  </div>;
}

/** Short chips and one-line summary shown in the report header. */
export function reportHighlights(analysis: LookAnalysis) {
  const { look } = analysis;
  return {
    chips: [SEASON_LABELS[look.color.season], FACE_LABELS[analysis.faceShape], look.features.eyeShape !== "unclear" ? VALUE_LABELS[look.features.eyeShape] : undefined].filter((chip): chip is string => Boolean(chip)),
    summary: SEASON_COPY[look.color.season],
  };
}

function ColorPanel({ analysis }: { analysis: LookAnalysis }) {
  const { t } = useI18n();
  const { color, photo } = analysis.look;
  return <div className="grid gap-5 lg:grid-cols-[.9fr_1.1fr]">
    <div className="rounded-2xl bg-clay/35 p-5">
      <p className="text-xs font-bold uppercase tracking-[.15em] text-ink/40">{t("Your color season")}</p>
      <h3 className="mt-2 font-display text-4xl tracking-tight">{t(SEASON_LABELS[color.season])}</h3>
      <p className="mt-1 text-xs font-bold text-ink/45">{t(CONFIDENCE_LABELS[color.seasonConfidence])}</p>
      <p className="mt-3 text-sm leading-6 text-ink/65">{t(SEASON_COPY[color.season])}</p>
      <p className="mt-3 text-sm leading-6 text-ink/55">{color.reason}</p>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {([[SKIN_DEPTH_LABEL, color.skinDepth], ["Undertone", color.undertone], ["Contrast", color.contrast]] as const).map(([label, value]) => <div key={label} className="rounded-xl bg-white/70 p-3"><dt className="text-[9px] font-bold uppercase tracking-wider text-ink/35">{t(label)}</dt><dd className="mt-1 text-xs font-bold">{t(VALUE_LABELS[value] ?? value)}</dd></div>)}
      </dl>
      {photoLimitsColor(photo) && <p role="note" className="mt-4 flex gap-2 rounded-xl bg-butter/55 px-3 py-2.5 text-xs leading-5 text-ink/70"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{t("Lighting, a beauty filter, heavy makeup or a turned face can change how skin color looks. For a more reliable season, retake the selfie facing a window in daylight, bare-faced and with filters off.")}</p>}
    </div>
    <div>
      <Swatches title={t("Colors that suit you")} ids={color.bestColors} />
      {color.avoidColors.length > 0 && <div className="mt-5"><Swatches title={t("Colors to wear with care")} ids={color.avoidColors} muted /></div>}
      <p className="mt-5 rounded-xl bg-sage/10 px-4 py-3 text-sm leading-6 text-ink/65">{color.tip}</p>
    </div>
  </div>;
}

function Swatches({ title, ids, muted }: { title: string; ids: string[]; muted?: boolean }) {
  const { locale } = useI18n();
  return <div>
    <p className="text-sm font-bold">{title}</p>
    <ul className="mt-3 grid grid-cols-4 gap-3">{ids.map(id => {
      const color = paletteColor(id);
      if (!color) return null;
      return <li key={id} className="text-center"><span aria-hidden="true" className={`mx-auto block aspect-square w-full max-w-16 rounded-2xl border border-ink/10 shadow-sm ${muted ? "opacity-80" : ""}`} style={{ backgroundColor: color.hex }} /><span className="mt-1.5 block text-[11px] font-semibold leading-4 text-ink/60">{locale === "zh" ? color.nameZh : color.name}</span></li>;
    })}</ul>
  </div>;
}

function FeaturesPanel({ analysis }: { analysis: LookAnalysis }) {
  const { t } = useI18n();
  const { features } = analysis.look;
  const items = [["Face shape", FACE_LABELS[analysis.faceShape]], ["Eyes", VALUE_LABELS[features.eyeShape]], ["Brows", VALUE_LABELS[features.browShape]], ["Lips", VALUE_LABELS[features.lipShape]]] as const;
  const hair = [["Hair length", analysis.hairLength], ["Density", analysis.hairDensity], ["Texture", analysis.texture], ["Thickness", analysis.thickness], ["Crown volume", analysis.crownVolume]] as const;
  return <div>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{items.map(([label, value]) => <div key={label} className="rounded-xl bg-clay/45 p-3"><dt className="text-[9px] font-bold uppercase tracking-wider text-ink/35">{t(label)}</dt><dd className="mt-1 text-sm font-bold">{t(value ?? "Unclear")}</dd></div>)}</dl>
    <p className="mt-4 text-sm leading-6 text-ink/65">{features.summary}</p>
    <p className="mt-3 text-sm leading-6 text-ink/55">{features.proportions}</p>
    <div className="mt-6 border-t border-ink/10 pt-5">
      <p className="text-sm font-bold">{t("Your hair now")}</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{hair.map(([label, value]) => <div key={label} className="rounded-xl bg-clay/45 p-3"><dt className="text-[9px] font-bold uppercase tracking-wider text-ink/35">{t(label)}</dt><dd className="mt-1 text-sm font-bold capitalize">{t(value)}</dd></div>)}</dl>
      <p className="mt-3 text-sm leading-6 text-ink/55">{analysis.faceSummary}</p>
    </div>
  </div>;
}

function MakeupPanel({ analysis, onTryOn, onTryMakeup, busy }: { analysis: LookAnalysis; onTryOn(): void; onTryMakeup(slug: MakeupLookSlug): void; busy: boolean }) {
  const { t, locale } = useI18n();
  const { makeup } = analysis.look;
  const tips = [["Base", makeup.tips.base], ["Brow makeup", makeup.tips.brows], ["Eye makeup", makeup.tips.eyes], ["Cheeks", makeup.tips.cheeks], ["Lip makeup", makeup.tips.lips]] as const;
  return <div>
    <p className="text-sm font-bold">{t("Makeup looks worth trying first")}</p>
    <ol className="mt-3 grid gap-3 lg:grid-cols-3">{makeup.recommendations.map((item, index) => {
      const look = makeupLook(item.lookSlug);
      if (!look) return null;
      return <li key={item.lookSlug} className="flex flex-col rounded-2xl bg-clay/45 p-5">
        <span className="font-mono text-xs text-ink/35">0{index + 1}</span>
        <h3 className="mt-3 font-display text-2xl">{locale === "zh" ? look.nameZh : look.name}</h3>
        <p className="mt-1 text-xs leading-5 text-ink/45">{locale === "zh" ? look.summaryZh : look.summary}</p>
        <p className="mt-3 text-sm leading-6 text-ink/65">{item.reason}</p>
        <button type="button" disabled={busy} onClick={() => onTryMakeup(look.slug)} className="mt-auto inline-flex min-h-11 items-center gap-1.5 pt-4 text-sm font-bold text-coral transition hover:text-ink disabled:cursor-wait disabled:opacity-50"><Sparkles className="size-4" /> {t("Try this look on my photo")}</button>
      </li>;
    })}</ol>
    <p className="mt-3 text-xs leading-5 text-ink/45">{t("Each preview uses 1 generation.")}{" "}<button type="button" onClick={onTryOn} className="font-bold text-coral underline-offset-2 hover:underline">{t("See all makeup looks")}</button></p>
    <div className="mt-6"><p className="text-sm font-bold">{t("Techniques for your features")}</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">{tips.map(([label, value]) => <div key={label} className="rounded-xl border border-ink/10 p-4"><dt className="text-xs font-bold text-coral">{t(label)}</dt><dd className="mt-1 text-sm leading-6 text-ink/65">{value}</dd></div>)}</dl>
    </div>
  </div>;
}

function GroomingPanel({ analysis }: { analysis: LookAnalysis }) {
  const { t } = useI18n();
  const { grooming } = analysis.look;
  return <div className="grid gap-3 sm:grid-cols-3">
    <div className="rounded-2xl bg-clay/45 p-5"><p className="text-xs font-bold text-coral">{t("Brow grooming")}</p><p className="mt-2 text-sm leading-6 text-ink/65">{grooming.brows}</p></div>
    <div className="rounded-2xl bg-clay/45 p-5"><p className="text-xs font-bold text-coral">{t("Facial hair")}</p><h3 className="mt-2 font-display text-xl">{t(VALUE_LABELS[grooming.beard])}</h3><p className="mt-2 text-sm leading-6 text-ink/65">{grooming.beardReason}</p></div>
    <div className="rounded-2xl bg-clay/45 p-5"><p className="text-xs font-bold text-coral">{t("Skincare basics")}</p><p className="mt-2 text-sm leading-6 text-ink/65">{grooming.skincare}</p></div>
  </div>;
}
