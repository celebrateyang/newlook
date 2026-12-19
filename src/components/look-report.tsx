"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertTriangle, ArrowLeftRight, Palette, ScanFace, Scissors, Sparkles, UserRound } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import { makeupLook, paletteColor, photoLimitsColor, type Presentation } from "../../shared/look";

type Tab = "color" | "features" | "makeup" | "hair" | "grooming";

const TAB_ORDER: Record<Presentation, Tab[]> = {
  feminine: ["color", "features", "makeup", "hair"],
  masculine: ["color", "features", "hair", "grooming"],
};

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

export function LookReport({ analysis, presentation, onPresentationChange, hairPanel }: { analysis: LookAnalysis; presentation: Presentation; onPresentationChange(next: Presentation): void; hairPanel: ReactNode }) {
  const { t } = useI18n();
  const tabs = TAB_ORDER[presentation];
  const [active, setActive] = useState<Tab>(tabs[0]);
  const current = tabs.includes(active) ? active : tabs[0];
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const baseId = useId();
  const { look } = analysis;
  const labels: Record<Tab, string> = { color: t("Colors"), features: t("Features"), makeup: t("Makeup"), hair: t("Hairstyles"), grooming: t("Grooming") };
  const icons: Record<Tab, ReactNode> = { color: <Palette className="size-4" />, features: <ScanFace className="size-4" />, makeup: <Sparkles className="size-4" />, hair: <Scissors className="size-4" />, grooming: <UserRound className="size-4" /> };

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.indexOf(current);
    const next = event.key === "ArrowRight" ? tabs[(index + 1) % tabs.length] : event.key === "ArrowLeft" ? tabs[(index - 1 + tabs.length) % tabs.length] : event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[tabs.length - 1] : undefined;
    if (!next) return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  const other: Presentation = presentation === "feminine" ? "masculine" : "feminine";
  return <section id="look-report" aria-labelledby={`${baseId}-title`} className="mt-6 scroll-mt-4 rounded-[1.6rem] bg-white p-5 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("Your look report")}</p>
        <h2 id={`${baseId}-title`} className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">{t("What suits you, from one selfie")}</h2>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-coral/10 px-3 py-1.5 text-coral">{t(SEASON_LABELS[look.color.season])}</span>
          <span className="rounded-full bg-clay/60 px-3 py-1.5 text-ink/60">{t(FACE_LABELS[analysis.faceShape])}</span>
          {look.features.eyeShape !== "unclear" && <span className="rounded-full bg-clay/60 px-3 py-1.5 text-ink/60">{t(VALUE_LABELS[look.features.eyeShape])}</span>}
        </div>
      </div>
      <button type="button" onClick={() => onPresentationChange(other)} className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-ink/15 px-3.5 py-2 text-xs font-bold text-ink/60 transition hover:border-coral hover:text-coral">
        <ArrowLeftRight className="size-3.5" /> {other === "masculine" ? t("Show men's advice") : t("Show women's advice")}
      </button>
    </div>

    <div role="tablist" aria-label={t("Look report sections")} className="mt-5 grid gap-1 rounded-2xl bg-clay/55 p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
      {tabs.map(tab => <button key={tab} ref={element => { tabRefs.current[tab] = element; }} type="button" role="tab" id={`${baseId}-tab-${tab}`} aria-controls={`${baseId}-panel-${tab}`} aria-selected={current === tab} tabIndex={current === tab ? 0 : -1} onKeyDown={onKeyDown} onClick={() => setActive(tab)} className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-bold transition sm:text-sm ${current === tab ? "bg-white text-coral shadow-sm" : "text-ink/50 hover:bg-white/60 hover:text-ink"}`}>
        <span className="hidden sm:inline">{icons[tab]}</span>{labels[tab]}
      </button>)}
    </div>

    {tabs.map(tab => <div key={tab} role="tabpanel" id={`${baseId}-panel-${tab}`} aria-labelledby={`${baseId}-tab-${tab}`} hidden={current !== tab} tabIndex={0} className="mt-5 focus-visible:outline-none">
      {current === tab && (tab === "color" ? <ColorPanel analysis={analysis} /> : tab === "features" ? <FeaturesPanel analysis={analysis} /> : tab === "makeup" ? <MakeupPanel analysis={analysis} /> : tab === "grooming" ? <GroomingPanel analysis={analysis} /> : hairPanel)}
    </div>)}

    <p className="mt-6 border-t border-ink/10 pt-4 text-xs leading-5 text-ink/40">{t("Based only on what is visible in this photo. Lighting, filters and makeup can change the result; it is styling guidance, not a professional diagnosis.")}</p>
  </section>;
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
  return <div>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{items.map(([label, value]) => <div key={label} className="rounded-xl bg-clay/45 p-3"><dt className="text-[9px] font-bold uppercase tracking-wider text-ink/35">{t(label)}</dt><dd className="mt-1 text-sm font-bold">{t(value ?? "Unclear")}</dd></div>)}</dl>
    <p className="mt-4 text-sm leading-6 text-ink/65">{features.summary}</p>
    <p className="mt-3 text-sm leading-6 text-ink/55">{features.proportions}</p>
  </div>;
}

function MakeupPanel({ analysis }: { analysis: LookAnalysis }) {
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
      </li>;
    })}</ol>
    <p className="mt-3 text-xs text-ink/45">{t("Makeup previews on your photo are coming soon.")}</p>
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
