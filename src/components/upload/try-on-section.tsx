"use client";

/* eslint-disable @next/next/no-img-element -- R2 result URLs are private, short-lived signatures and must bypass the image optimizer cache. */

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, ImageUp, LoaderCircle, RotateCcw, Scissors, Sparkles, Users, ZoomIn } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import Link from "@/components/localized-link";
import { QuotaNotice } from "@/components/results/quota-notice";
import { AdvisorPreferenceFields } from "@/components/advisor-preferences";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import { STARTER_HAIRSTYLES, type StarterHairstyleSlug } from "@/lib/hairstyles/catalog";
import { assessFeasibility } from "@/lib/hairstyles/feasibility";
import type { AdvisorPreferences } from "../../../shared/advisor";
import { MAKEUP_LOOKS, makeupLook, type MakeupLookSlug, type Presentation } from "../../../shared/look";

export type DiscoveryMode = "recommend" | "browse" | "reference";
export type GeneratedResult = { url: string; styleName: string; styleSlug?: StarterHairstyleSlug; makeupSlug?: MakeupLookSlug; generationId: string };
export type TryOnKind = "makeup" | "hair";

export const makeupPreviewImage = (slug: string) => `/images/makeup/${slug}-v1.webp`;

/** Step 3: try looks on the user's own photo. The preview appears here, next to the choices. */
export function TryOnSection(props: {
  analysis?: LookAnalysis;
  presentation: Presentation;
  preview?: string;
  photosVisible: boolean;
  mode: DiscoveryMode;
  busy: boolean;
  uploadedKey?: string;
  preferences: AdvisorPreferences;
  analysisPreferences: AdvisorPreferences;
  preferencesChanged: boolean;
  generatedResult?: GeneratedResult;
  generatingStyle?: StarterHairstyleSlug;
  generatingMakeup?: MakeupLookSlug;
  generationInProgress: boolean;
  kind: TryOnKind;
  onKindChange(kind: TryOnKind): void;
  onGenerateMakeup(slug: MakeupLookSlug): void;
  pendingStyleName: string;
  referencePreview?: string;
  referenceBusy: boolean;
  referenceStatus?: string;
  copyHairColor: boolean;
  error?: string;
  quotaRefreshKey: string;
  onRecommend(): void;
  onBrowse(): void;
  onReference(): void;
  onPreferencesChange(next: AdvisorPreferences): void;
  onUpdateReport(): void;
  onGenerate(style: StarterHairstyleSlug): void;
  onChooseReference(): void;
  onDropReference(file?: File): void;
  onCopyHairColor(value: boolean): void;
  onGenerateReference(): void;
  onOpenResult(generationId: string): void;
}) {
  const { t } = useI18n();
  const { analysis, mode, generatedResult, generationInProgress } = props;
  const switchBusy = props.busy || props.generationInProgress;
  const showKindSwitch = props.presentation === "feminine";
  const scrollToMethods = () => document.getElementById(props.kind === "makeup" && showKindSwitch ? "makeup-picker" : "discovery-heading")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return <section id="try-on" aria-labelledby="try-on-heading" className="mt-6 scroll-mt-20 rounded-[1.6rem] bg-white p-5 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-7">
    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
      <div><p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("Step 3")}</p><h2 id="try-on-heading" className="mt-1 font-display text-3xl tracking-tight">{t("Try looks on your photo")}</h2></div>
      <QuotaNotice compact refreshKey={props.quotaRefreshKey} />
    </div>

    {showKindSwitch && <div className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-clay/55 p-1" role="group" aria-label={t("Choose what to try on")}>
      {([["makeup", "Try makeup", <Sparkles key="m" className="size-4" />], ["hair", "Try hairstyles", <Scissors key="h" className="size-4" />]] as const).map(([value, label, icon]) => <button key={value} type="button" onClick={() => props.onKindChange(value)} aria-pressed={props.kind === value} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${props.kind === value ? "bg-coral text-white shadow-sm" : "text-ink/55 hover:bg-white/60 hover:text-ink"}`}>{icon}{t(label)}</button>)}
    </div>}

    {(generatedResult || generationInProgress) && props.preview && <TryOnResult preview={props.preview} photosVisible={props.photosVisible} result={generatedResult} inProgress={generationInProgress} makeupInProgress={Boolean(props.generatingMakeup)} pendingStyleName={props.pendingStyleName} onOpen={props.onOpenResult} onTryAnother={scrollToMethods} />}
    {props.error && <p role="alert" className="mt-4 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">{t(props.error)}</p>}

    {props.kind === "makeup" && showKindSwitch ? <MakeupPicker analysis={analysis} generating={props.generatingMakeup} disabled={switchBusy || !props.uploadedKey} selected={generatedResult?.makeupSlug} onGenerate={props.onGenerateMakeup} /> : <div className="mt-6">
      <HairMethodSwitch mode={mode} busy={switchBusy} hasReport={Boolean(analysis)} onRecommend={props.onRecommend} onBrowse={props.onBrowse} onReference={props.onReference} />
      {mode === "recommend" && analysis && <>
        <AnalysisResult analysis={analysis} preferences={props.analysisPreferences} generatingStyle={props.generatingStyle} selectedStyle={generatedResult?.styleSlug} onGenerate={props.onGenerate} />
        <details className="mt-5 rounded-2xl border border-ink/10 px-4 py-3" open={props.preferencesChanged || undefined}>
          <summary className="cursor-pointer text-sm font-bold">{t("Adjust hairstyle preferences (optional)")}</summary>
          <AdvisorPreferenceFields disabled={switchBusy} value={props.preferences} onChange={props.onPreferencesChange} />
          {props.preferencesChanged && <button type="button" disabled={switchBusy} onClick={props.onUpdateReport} className="button-secondary mt-4 disabled:opacity-50">{t("Update the report with these preferences")}</button>}
          {props.preferencesChanged && <p className="mt-2 text-xs text-ink/45">{t("Uses 1 of today's analyses.")}</p>}
        </details>
      </>}
      {mode === "browse" && props.uploadedKey && <BrowseCatalog initialPresentation={props.presentation} generatingStyle={props.generatingStyle} selectedStyle={generatedResult?.styleSlug} onGenerate={props.onGenerate} />}
      {mode === "reference" && props.uploadedKey && <ReferenceTransferPanel preview={props.referencePreview} copyHairColor={props.copyHairColor} busy={props.referenceBusy} status={props.referenceStatus} onChoose={props.onChooseReference} onDrop={props.onDropReference} onCopyHairColor={props.onCopyHairColor} onGenerate={props.onGenerateReference} />}
    </div>}
  </section>;
}

function TryOnResult({ preview, photosVisible, result, inProgress, makeupInProgress, pendingStyleName, onOpen, onTryAnother }: { preview: string; photosVisible: boolean; result?: GeneratedResult; inProgress: boolean; makeupInProgress: boolean; pendingStyleName: string; onOpen(generationId: string): void; onTryAnother(): void }) {
  const { t, locale } = useI18n();
  const isMakeup = inProgress ? makeupInProgress : Boolean(result?.makeupSlug);
  const lookName = (slug?: string, fallback = "") => { const look = slug ? makeupLook(slug) : undefined; return look ? (locale === "zh" ? look.nameZh : look.name) : t(fallback); };
  const pendingName = makeupInProgress ? lookName(MAKEUP_LOOKS.find((look) => look.name === pendingStyleName)?.slug, pendingStyleName) : t(pendingStyleName);
  const resultName = result ? (result.makeupSlug ? lookName(result.makeupSlug, result.styleName) : t(result.styleName)) : "";
  const [revealed, setRevealed] = useState(false);
  const blur = photosVisible || revealed ? "" : "scale-105 blur-xl";
  return <div id="try-on-preview" className="mt-5 scroll-mt-20 rounded-2xl bg-clay/30 p-3 sm:p-4">
    <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr] lg:items-center">
      <div className="relative grid grid-cols-2 gap-1 overflow-hidden rounded-xl bg-ink/[.06]">
        <div className="relative aspect-[4/5] overflow-hidden"><Image src={preview} alt={t("Original selfie")} fill sizes="(min-width: 1024px) 30vw, 50vw" className={`object-cover object-top transition ${blur}`} unoptimized /><ImageLabel>{t("Original")}</ImageLabel></div>
        {inProgress ? <div className="relative aspect-[4/5] overflow-hidden bg-clay" role="status" aria-live="polite" aria-label={t("Generating {style} preview", { style: pendingName })}>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(242,222,163,.75),rgba(233,223,211,.92)_58%,rgba(247,244,237,.98))]" />
          <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-coral text-white"><LoaderCircle className="size-5 animate-spin" /></span>
            <p className="mt-3 font-display text-lg leading-tight">{t("Creating")}{" "}{pendingName}</p>
            <div className="mt-3 h-1.5 w-3/4 max-w-48 overflow-hidden rounded-full bg-white/80"><span className="generation-progress block h-full w-1/2 rounded-full bg-coral" /></div>
            <p className="mt-2 text-[10px] font-semibold text-ink/45">{t("Usually about one minute")}</p>
          </div>
          <ImageLabel>{t("Generating")}</ImageLabel>
        </div> : result && <button type="button" onClick={() => onOpen(result.generationId)} className="group relative aspect-[4/5] cursor-zoom-in overflow-hidden" aria-label={isMakeup ? t("Open the full {style} result with zoom, comparison and makeup steps", { style: resultName }) : t("Open {style} full result with zoom, comparison and salon details", { style: resultName })}>
          <img src={result.url} alt={isMakeup ? t("{style} makeup preview", { style: resultName }) : t("{style} hairstyle preview", { style: resultName })} className={`size-full object-cover object-top transition duration-500 group-hover:scale-[1.03] ${blur}`} />
          <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-white/90 text-coral shadow-sm"><ZoomIn className="size-4" /></span>
          <ImageLabel>{t("Latest result")}</ImageLabel>
        </button>}
        {!photosVisible && !revealed && <button type="button" onClick={() => setRevealed(true)} className="absolute inset-0 z-10 m-auto h-fit w-fit rounded-full bg-white/95 px-4 py-2 text-xs font-bold shadow-lg">{t("Reveal photos")}</button>}
      </div>
      <div>
        <p className="text-xs font-bold uppercase tracking-[.15em] text-ink/40">{inProgress ? t("Creating your preview") : isMakeup ? t("Your makeup preview") : t("Your try-on")}</p>
        <h3 className="mt-1 font-display text-2xl leading-tight">{inProgress ? pendingName : resultName}</h3>
        <p className="mt-2 text-sm leading-6 text-ink/55">{isMakeup
          ? (inProgress ? t("The AI aims to change only the makeup and keep your face, skin texture and hair as photographed.") : t("Compare it with your original. The full result has zoom, a side-by-side view and step-by-step makeup instructions."))
          : (inProgress ? t("The AI aims to change your hairstyle while retaining facial details. Check the finished preview against your original.") : t("Compare it with your original. The full result has zoom, a side-by-side view and a guide for your stylist."))}</p>
        {result && !inProgress && <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
          <button type="button" onClick={() => onOpen(result.generationId)} className="button-primary">{t("View full result")} <ArrowRight className="size-4" /></button>
          <button type="button" onClick={onTryAnother} className="button-secondary"><RotateCcw className="size-4" /> {isMakeup ? t("Try another look") : t("Try another style")}</button>
          <Link href="/looks" className="inline-flex min-h-11 items-center justify-center gap-1.5 text-xs font-bold text-coral hover:text-ink sm:justify-start"><Users className="size-3.5" /> {t("Ask friends to help me choose")}</Link>
        </div>}
      </div>
    </div>
  </div>;
}

function HairMethodSwitch({ mode, busy, hasReport, onRecommend, onBrowse, onReference }: { mode: DiscoveryMode; busy: boolean; hasReport: boolean; onRecommend(): void; onBrowse(): void; onReference(): void }) {
  const { t } = useI18n();
  const options: Array<[DiscoveryMode, string, () => void]> = [
    ...(hasReport ? [["recommend", "Recommended for you", onRecommend] as [DiscoveryMode, string, () => void]] : []),
    ["browse", "Browse library", onBrowse],
    ["reference", "Use a reference photo", onReference],
  ];
  return <div id="discovery-heading" className="scroll-mt-20">
    <p className="mb-2 text-sm font-bold">{t("Try a hairstyle")}</p>
    <div className="grid gap-1 rounded-2xl bg-clay/55 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="group" aria-label={t("Change hairstyle discovery method")}>
      {options.map(([value, label, onClick]) => <button key={value} type="button" disabled={busy} onClick={onClick} aria-pressed={mode === value} className={`min-h-11 rounded-xl px-2 py-2.5 text-xs font-bold transition sm:text-sm ${mode === value ? "bg-white text-coral shadow-sm" : "text-ink/50 hover:bg-white/60 hover:text-ink"}`}>{t(label)}</button>)}
    </div>
  </div>;
}

function ReferenceTransferPanel({ preview, copyHairColor, busy, status, onChoose, onDrop, onCopyHairColor, onGenerate }: { preview?: string; copyHairColor: boolean; busy: boolean; status?: string; onChoose(): void; onDrop(file?: File): void; onCopyHairColor(value: boolean): void; onGenerate(): void }) {
  const { t } = useI18n();
  return <section className="mt-5 scroll-mt-4" id="reference-transfer" aria-labelledby="reference-heading">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h3 className="font-display text-2xl tracking-tight" id="reference-heading">{t("Bring a hairstyle you already love")}</h3></div><p className="max-w-md text-sm leading-6 text-ink/50">{t("Use a celebrity, social, or salon photo. We use only its hairstyle as the reference.")}</p></div>
    <div className="mt-5 grid gap-5 lg:grid-cols-[.9fr_1.1fr]">
      <div>
        {preview ? <div className="relative overflow-hidden rounded-2xl bg-clay/45"><img src={preview} alt={t("Selected hairstyle reference")} className="max-h-[440px] min-h-72 w-full object-contain" /><span className="absolute bottom-3 left-3 rounded-full bg-ink/75 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.15em] text-white">{t("Hairstyle reference")}</span></div> : <button type="button" onClick={onChoose} onDrop={(event) => { event.preventDefault(); onDrop(event.dataTransfer.files[0]); }} onDragOver={(event) => event.preventDefault()} className="group flex min-h-80 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-ink/20 bg-clay/30 px-6 text-center transition hover:border-coral hover:bg-clay/55">
          <span className="grid size-14 place-items-center rounded-full bg-coral text-white"><ImageUp className="size-6" /></span><span className="mt-5 text-lg font-bold">{t("Choose a reference photo")}</span><span className="mt-2 text-sm text-ink/50">{t("or drop it here")}</span><span className="mt-5 text-xs text-ink/40">{t("JPG, PNG or WebP · Max 10 MB")}</span>
        </button>}
        {preview && <button type="button" disabled={busy} onClick={onChoose} className="button-secondary mt-3 w-full disabled:opacity-50"><RotateCcw className="size-4" /> {" "}{t("Replace reference")}</button>}
      </div>
      <div className="flex flex-col rounded-2xl bg-clay/35 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[.15em] text-ink/40">{t("What newself transfers")}</p>
        <ul className="mt-4 space-y-3 text-sm leading-6 text-ink/65"><li className="flex gap-2"><Check className="mt-1 size-4 shrink-0 text-deep-sage" /> {" "}{t("Silhouette, length, bangs, layering, parting, volume and texture")}</li><li className="flex gap-2"><Check className="mt-1 size-4 shrink-0 text-deep-sage" /> {" "}{t("Aim to preserve your face, expression, body, clothes and background")}</li><li className="flex gap-2"><Check className="mt-1 size-4 shrink-0 text-deep-sage" /> {" "}{t("Compare with your selfie; AI can drift toward the reference person's face")}</li></ul>
        <label className="mt-6 flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-ink/10 bg-white p-4"><span><span className="block text-sm font-bold">{t("Copy hair color")}</span><span className="mt-1 block text-xs leading-5 text-ink/45">{t("Off by default. Leave this off to keep your current color.")}</span></span><input type="checkbox" checked={copyHairColor} disabled={busy} onChange={(event) => onCopyHairColor(event.target.checked)} className="size-5 accent-coral" /></label>
        <button type="button" disabled={!preview || busy} onClick={onGenerate} className="button-primary mt-auto w-full disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{t(status) || t("Try this reference hairstyle")}</button>
        <p className="mt-3 text-center text-xs font-semibold text-ink/45">{t("Uses 1 preview · Usually about one minute")}</p>
        <p className="mt-2 text-center text-xs leading-5 text-ink/40">{t("AI previews can differ from the reference. Your stylist should assess what is achievable with your current hair.")}</p>
      </div>
    </div>
  </section>;
}

function BrowseCatalog({ initialPresentation, generatingStyle, selectedStyle, onGenerate }: { initialPresentation: Presentation; generatingStyle?: StarterHairstyleSlug; selectedStyle?: StarterHairstyleSlug; onGenerate(style: StarterHairstyleSlug): void }) {
  const { t } = useI18n();
  const [presentation, setPresentation] = useState<Presentation>(initialPresentation);
  const visibleStyles = STARTER_HAIRSTYLES.filter((style) => style.presentation === presentation);
  return <section className="mt-5 scroll-mt-4" id="hairstyle-library" aria-labelledby="library-heading">
    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end"><div><h3 className="font-display text-2xl tracking-tight" id="library-heading">{t("Choose a style")}</h3></div><p className="max-w-md text-sm leading-6 text-ink/50">{t("Pick a look to preview on your photo. You can switch collections at any time.")}</p></div>
    <div className="mt-5 max-w-xl" role="group" aria-label={t("Choose hairstyle collection")}><p className="mb-2 text-xs font-bold text-ink/55">{t("Collection")}</p><div className="grid grid-cols-2 rounded-2xl bg-clay/55 p-1">
      <button type="button" onClick={() => setPresentation("feminine")} aria-pressed={presentation === "feminine"} className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${presentation === "feminine" ? "bg-coral text-white shadow-sm" : "text-ink/55 hover:text-ink"}`}>{t("Female")}</button>
      <button type="button" onClick={() => setPresentation("masculine")} aria-pressed={presentation === "masculine"} className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${presentation === "masculine" ? "bg-coral text-white shadow-sm" : "text-ink/55 hover:text-ink"}`}>{t("Male")}</button>
    </div></div>
    <div className="mt-5 flex items-center justify-between gap-3"><p className="text-sm font-bold">{t("Hairstyle")}{" "}<span className="ml-1 rounded-full bg-clay/65 px-2 py-1 text-[10px] text-ink/45">{visibleStyles.length} {" "}{t("styles")}</span></p><p className="text-xs text-ink/35">{t("Scroll to explore →")}</p></div>
    <div className="mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-3 pr-8 [scrollbar-color:rgba(53,43,35,.25)_transparent] [scrollbar-width:thin]">{visibleStyles.map((style) => {
      const isGenerating = generatingStyle === style.slug;
      const isSelected = selectedStyle === style.slug;
      return <button type="button" key={style.slug} disabled={Boolean(generatingStyle)} onClick={() => onGenerate(style.slug)} className={`group w-[42%] shrink-0 snap-start overflow-hidden rounded-2xl border bg-white text-left transition hover:-translate-y-0.5 hover:border-coral/55 hover:shadow-[0_12px_30px_rgba(224,102,78,.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-wait disabled:hover:translate-y-0 sm:w-40 ${isSelected ? "border-coral ring-1 ring-coral/20" : "border-ink/10"}`} aria-label={t("Generate a {style} preview. Uses one preview and usually takes about one minute.", { style: t(style.name) })}>
        <div className="relative aspect-square overflow-hidden bg-clay"><Image src={style.previewImage} alt={t("AI catalog preview: {style}", { style: t(style.name) })} fill sizes="160px" className="object-cover transition duration-500 group-hover:scale-[1.035]" />{isGenerating && <span className="absolute inset-0 grid place-items-center bg-ink/45 text-white"><LoaderCircle className="size-5 animate-spin" /></span>}{isSelected && !isGenerating && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-coral text-white shadow-sm"><Check className="size-3.5" /></span>}</div>
        <div className="p-3"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{t(style.name)}</h3><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-ink/40">{t(style.category)}</p><span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-coral">{isGenerating ? t("Generating…") : isSelected ? t("Preview shown") : t("Try this style")}</span><span className="mt-1 block text-[9px] text-ink/35">{t("1 preview · ~1 min")}</span></div>
      </button>;
    })}</div><p className="mt-1 text-xs leading-5 text-ink/40">{t("AI catalog previews use fictional models. Female and Male organize the visual collection; any style can still be tried on your photo.")}</p>
  </section>;
}

function AnalysisResult({ analysis, preferences, generatingStyle, selectedStyle, onGenerate }: { analysis: LookAnalysis; preferences: AdvisorPreferences; generatingStyle?: StarterHairstyleSlug; selectedStyle?: StarterHairstyleSlug; onGenerate(style: StarterHairstyleSlug): void }) {
  const { t, locale } = useI18n();
  return <div className="mt-5 scroll-mt-4" id="recommendations">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h3 className="font-display text-2xl tracking-tight">{t("Hairstyles worth trying first")}</h3></div><p className="max-w-md text-sm leading-6 text-ink/50">{t("We considered your visible face proportions and current hair—not just what is trending.")}</p></div>
        <p className="mt-2 text-xs text-ink/45">{t("Select a match to generate its preview.")}</p>
    <div className="mt-3 grid gap-3 lg:grid-cols-3">{analysis.recommendations.map((item, index) => {
      const catalogStyle = STARTER_HAIRSTYLES.find((style) => style.slug === item.styleSlug || style.name === item.name);
      const styleSlug = item.styleSlug ?? catalogStyle?.slug;
      const isGenerating = Boolean(styleSlug && generatingStyle === styleSlug);
      const isSelected = Boolean(styleSlug && selectedStyle === styleSlug);
      const feasibility = styleSlug ? assessFeasibility(styleSlug, analysis, preferences, locale) : undefined;
      return <button type="button" disabled={Boolean(generatingStyle) || !styleSlug} onClick={() => { if (styleSlug) onGenerate(styleSlug); }} className="group flex overflow-hidden rounded-2xl border border-transparent bg-clay/45 text-left transition hover:-translate-y-0.5 hover:border-coral/55 hover:bg-coral/[.06] hover:shadow-[0_16px_40px_rgba(224,102,78,.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-wait disabled:hover:translate-y-0" key={styleSlug ?? item.name} aria-label={t("Generate a {style} preview. Uses one preview and usually takes about one minute.", { style: t(catalogStyle?.name ?? item.name) })}>
        <div className="flex w-full flex-col">{catalogStyle && <div className="relative aspect-[4/3] overflow-hidden bg-clay"><Image src={catalogStyle.previewImage} alt={t("AI catalog preview: {style}", { style: t(catalogStyle.name) })} fill sizes="(min-width: 1024px) 30vw, 90vw" className="object-cover object-[center_32%] transition duration-500 group-hover:scale-[1.025]" /><span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-ink/60 shadow-sm backdrop-blur">{t("AI preview")}</span></div>}
        <div className="flex flex-1 flex-col p-5"><div className="flex w-full items-center justify-between gap-3"><span className="font-mono text-xs text-ink/35">0{index + 1}</span><span className="rounded-full bg-sage/15 px-2.5 py-1 text-xs font-bold text-deep-sage">{t("Worth discussing")}</span></div>
        <h3 className="mt-5 font-display text-2xl">{t(catalogStyle?.name ?? item.name)}</h3><p className="mt-2 text-sm leading-6 text-ink/55">{item.reason}</p>
        {feasibility && <div className="mt-3 rounded-xl bg-white/70 p-3 text-xs leading-5 text-ink/70"><p className="font-bold">{feasibility.title}</p><p className="mt-1">{feasibility.reasons[0]}</p></div>}
        <div className="mt-auto flex w-full items-end justify-between gap-3 pt-5"><span><span className="block text-[10px] font-bold uppercase tracking-[.14em] text-ink/35">{t(catalogStyle?.maintenance.toLowerCase() ?? item.maintenance)} {" "}{t("maintenance")}</span><span className="mt-1 block text-[9px] text-ink/35">{t("1 preview · ~1 min")}</span></span><span className="inline-flex items-center gap-1.5 text-xs font-bold text-coral">{isGenerating ? <><LoaderCircle className="size-3.5 animate-spin" /> {" "}{t("Generating")}</> : isSelected ? <><CheckCircle2 className="size-3.5" /> {" "}{t("Preview shown")}</> : <>{t("Try this style")}{" "}<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></>}</span></div></div></div>
      </button>;
    })}</div>
  </div>;
}

function MakeupPicker({ analysis, generating, disabled, selected, onGenerate }: { analysis?: LookAnalysis; generating?: MakeupLookSlug; disabled: boolean; selected?: MakeupLookSlug; onGenerate(slug: MakeupLookSlug): void }) {
  const { t, locale } = useI18n();
  const recommendations = analysis?.look.makeup.recommendations ?? [];
  const reasonFor = (slug: string) => recommendations.find((item) => item.lookSlug === slug)?.reason;
  const recommended = recommendations.map((item) => makeupLook(item.lookSlug)).filter((look) => look !== undefined);
  const others = MAKEUP_LOOKS.filter((look) => !recommended.some((item) => item.slug === look.slug));
  const card = (look: (typeof MAKEUP_LOOKS)[number], featured: boolean) => {
    const isGenerating = generating === look.slug;
    const isSelected = selected === look.slug;
    const name = locale === "zh" ? look.nameZh : look.name;
    const reason = featured ? reasonFor(look.slug) : undefined;
    return <button key={look.slug} type="button" disabled={disabled} onClick={() => onGenerate(look.slug)} aria-label={t("Try {style} on your photo. Uses one preview and usually takes about one minute.", { style: name })} className={`group flex flex-col overflow-hidden rounded-2xl border bg-white text-left transition hover:-translate-y-0.5 hover:border-coral/55 hover:shadow-[0_12px_30px_rgba(224,102,78,.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-wait disabled:hover:translate-y-0 ${isSelected ? "border-coral ring-1 ring-coral/20" : "border-ink/10"}`}>
      <div className="relative aspect-square overflow-hidden bg-clay">
        <Image src={makeupPreviewImage(look.slug)} alt={t("AI example of {style} on a fictional model", { style: name })} fill sizes={featured ? "(min-width: 1024px) 30vw, 90vw" : "(min-width: 1024px) 18vw, 45vw"} className="object-cover object-[center_30%] transition duration-500 group-hover:scale-[1.03]" />
        {isGenerating && <span className="absolute inset-0 grid place-items-center bg-ink/45 text-white"><LoaderCircle className="size-5 animate-spin" /></span>}
        {isSelected && !isGenerating && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-coral text-white shadow-sm"><Check className="size-3.5" /></span>}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h4 className={`font-bold leading-5 ${featured ? "font-display text-xl" : "text-sm"}`}>{name}</h4>
        <p className="mt-1 text-xs leading-5 text-ink/50">{locale === "zh" ? look.summaryZh : look.summary}</p>
        {reason && <p className="mt-2 text-xs leading-5 text-ink/65">{reason}</p>}
        <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-bold text-coral">{isGenerating ? <><LoaderCircle className="size-3.5 animate-spin" /> {t("Generating…")}</> : isSelected ? <><CheckCircle2 className="size-3.5" /> {t("Preview shown")}</> : <>{t("Try this look")} <ArrowRight className="size-3.5" /></>}</span>
        <span className="mt-1 text-[9px] text-ink/35">{t("1 preview · ~1 min")}</span>
      </div>
    </button>;
  };
  return <div id="makeup-picker" className="mt-6 scroll-mt-20">
    {recommended.length > 0 && <>
      <h3 className="font-display text-2xl tracking-tight">{t("Makeup looks worth trying first")}</h3>
      <p className="mt-1 text-xs text-ink/45">{t("Chosen for your features and coloring. Select one to see it on your photo.")}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">{recommended.map((look) => card(look, true))}</div>
    </>}
    <h3 className={`text-sm font-bold ${recommended.length ? "mt-6" : ""}`}>{recommended.length ? t("More makeup looks") : t("Choose a makeup look")}</h3>
    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{(recommended.length ? others : MAKEUP_LOOKS).map((look) => card(look, false))}</div>
    <p className="mt-3 text-xs leading-5 text-ink/40">{t("Example images use a fictional model. The preview changes only the makeup; compare it with your original.")}</p>
  </div>;
}

function ImageLabel({ children }: { children: React.ReactNode }) {
  return <span className="absolute bottom-3 left-3 rounded-full bg-ink/75 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.15em] text-white backdrop-blur">{children}</span>;
}
