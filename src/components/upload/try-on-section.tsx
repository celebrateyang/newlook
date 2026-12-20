"use client";

/* eslint-disable @next/next/no-img-element -- R2 result URLs are private, short-lived signatures and must bypass the image optimizer cache. */

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, ImageUp, Layers, LoaderCircle, Plus, RotateCcw, Scissors, Sparkles, Users, ZoomIn } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import Link from "@/components/localized-link";
import { QuotaNotice } from "@/components/results/quota-notice";
import { AdvisorPreferenceFields } from "@/components/advisor-preferences";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import { STARTER_HAIRSTYLES, type StarterHairstyleSlug } from "@/lib/hairstyles/catalog";
import { assessFeasibility } from "@/lib/hairstyles/feasibility";
import type { AdvisorPreferences } from "../../../shared/advisor";
import { MAKEUP_LOOKS, makeupLook, type MakeupLookSlug, type Presentation } from "../../../shared/look";
import { boardView, type BoardItem, type BoardKind, type BoardState } from "@/lib/look/board";

export type DiscoveryMode = "recommend" | "browse" | "reference";
export type PendingTryOn = { kind: BoardKind; name: string };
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
  board: BoardState;
  pending?: PendingTryOn;
  generatingStyle?: StarterHairstyleSlug;
  generatingMakeup?: MakeupLookSlug;
  generationInProgress: boolean;
  kind: TryOnKind;
  onKindChange(kind: TryOnKind): void;
  onGenerateMakeup(slug: MakeupLookSlug): void;
  onSelectBoard(generationId: string): void;
  onCombine(): void;
  referencePreview?: string;
  referenceBusy: boolean;
  referenceStatus?: string;
  copyHairColor: boolean;
  error?: string;
  /** The last preview was refused for lack of credits. */
  needsCredits?: boolean;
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
  const { analysis, mode } = props;
  const switchBusy = props.busy || props.generationInProgress;
  const showKindSwitch = props.presentation === "feminine";
  const view = boardView(props.board);
  const pick = (kind: TryOnKind) => {
    props.onKindChange(kind);
    requestAnimationFrame(() => document.getElementById(kind === "makeup" && showKindSwitch ? "makeup-picker" : "discovery-heading")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return <section id="try-on" aria-labelledby="try-on-heading" className="mt-6 scroll-mt-20 rounded-[1.6rem] bg-white p-5 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-7">
    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
      <div><p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("Step 3")}</p><h2 id="try-on-heading" className="mt-1 font-display text-3xl tracking-tight">{t("Try looks on your photo")}</h2></div>
      <QuotaNotice compact refreshKey={props.quotaRefreshKey} />
    </div>

    {props.preview && <TryOnBoard preview={props.preview} photosVisible={props.photosVisible} board={props.board} pending={props.pending} showMakeup={showKindSwitch} locked={switchBusy} onSelect={props.onSelectBoard} onOpen={props.onOpenResult} onCombine={props.onCombine} onPick={pick} />}
    {props.error && <div role="alert" className="mt-4 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">
      <p>{t(props.error)}</p>
      {props.needsCredits && <p className="mt-2"><Link href="/pricing" className="font-bold text-coral underline underline-offset-2">{t("Buy a credit pack")}</Link><span className="text-ink/50">{" · "}{t("After paying you come back here, with your selfie and previews kept.")}</span></p>}
    </div>}

    {showKindSwitch && <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-clay/55 p-1" role="group" aria-label={t("Choose what to try on")}>
      {([["makeup", "Try makeup", <Sparkles key="m" className="size-4" />], ["hair", "Try hairstyles", <Scissors key="h" className="size-4" />]] as const).map(([value, label, icon]) => <button key={value} type="button" onClick={() => props.onKindChange(value)} aria-pressed={props.kind === value} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${props.kind === value ? "bg-coral text-white shadow-sm" : "text-ink/55 hover:bg-white/60 hover:text-ink"}`}>{icon}{t(label)}</button>)}
    </div>}

    {props.kind === "makeup" && showKindSwitch ? <MakeupPicker analysis={analysis} generating={props.generatingMakeup} disabled={switchBusy || !props.uploadedKey} selected={view.makeup?.makeupSlug as MakeupLookSlug | undefined} onGenerate={props.onGenerateMakeup} /> : <div className="mt-6">
      <HairMethodSwitch mode={mode} busy={switchBusy} hasReport={Boolean(analysis)} onRecommend={props.onRecommend} onBrowse={props.onBrowse} onReference={props.onReference} />
      {mode === "recommend" && analysis && <>
        <AnalysisResult analysis={analysis} preferences={props.analysisPreferences} generatingStyle={props.generatingStyle} disabled={switchBusy} selectedStyle={view.hair?.styleSlug} onGenerate={props.onGenerate} />
        <details className="mt-5 rounded-2xl border border-ink/10 px-4 py-3" open={props.preferencesChanged || undefined}>
          <summary className="cursor-pointer text-sm font-bold">{t("Adjust hairstyle preferences (optional)")}</summary>
          <AdvisorPreferenceFields disabled={switchBusy} value={props.preferences} onChange={props.onPreferencesChange} />
          {props.preferencesChanged && <button type="button" disabled={switchBusy} onClick={props.onUpdateReport} className="button-secondary mt-4 disabled:opacity-50">{t("Update the report with these preferences")}</button>}
          {props.preferencesChanged && <p className="mt-2 text-xs text-ink/45">{t("Uses 1 of today's analyses.")}</p>}
        </details>
      </>}
      {mode === "browse" && props.uploadedKey && <BrowseCatalog initialPresentation={props.presentation} generatingStyle={props.generatingStyle} disabled={switchBusy} selectedStyle={view.hair?.styleSlug} onGenerate={props.onGenerate} />}
      {mode === "reference" && props.uploadedKey && <ReferenceTransferPanel preview={props.referencePreview} copyHairColor={props.copyHairColor} busy={props.referenceBusy} locked={switchBusy} status={props.referenceStatus} onChoose={props.onChooseReference} onDrop={props.onDropReference} onCopyHairColor={props.onCopyHairColor} onGenerate={props.onGenerateReference} />}
    </div>}
  </section>;
}

/** Display name of a board result in the current language. */
function useItemName() {
  const { t, locale } = useI18n();
  return (item: Pick<BoardItem, "name" | "nameZh">) => locale === "zh" && item.nameZh ? item.nameZh : t(item.name);
}

/**
 * The try-on board: original, hairstyle, makeup and hairstyle + makeup side by side, each kind in its own slot.
 * Earlier results of this selfie sit underneath and can be put back into their slot for free.
 */
function TryOnBoard({ preview, photosVisible, board, pending, showMakeup, locked, onSelect, onOpen, onCombine, onPick }: { preview: string; photosVisible: boolean; board: BoardState; pending?: PendingTryOn; showMakeup: boolean; locked: boolean; onSelect(generationId: string): void; onOpen(generationId: string): void; onCombine(): void; onPick(kind: TryOnKind): void }) {
  const { t } = useI18n();
  const itemName = useItemName();
  const [revealed, setRevealed] = useState(false);
  const view = boardView(board);
  const blur = photosVisible || revealed ? "" : "scale-105 blur-xl";
  const hasResults = board.items.length > 0;
  const kindLabel: Record<BoardKind, string> = { hair: "Hairstyle", makeup: "Makeup", combo: "Hairstyle + makeup" };

  const resultTile = (kind: BoardKind, item: BoardItem | undefined, empty: React.ReactNode, stale = false) => {
    if (pending?.kind === kind) return <Tile label={t(kindLabel[kind])}>
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,rgba(242,222,163,.75),rgba(233,223,211,.92)_58%,rgba(247,244,237,.98))] px-3 text-center" role="status" aria-live="polite" aria-label={t("Generating {style} preview", { style: pending.name })}>
        <span className="grid size-10 place-items-center rounded-full bg-coral text-white"><LoaderCircle className="size-5 animate-spin" /></span>
        <p className="mt-3 text-sm font-bold leading-5">{pending.name}</p>
        <div className="mt-3 h-1.5 w-3/4 max-w-40 overflow-hidden rounded-full bg-white/80"><span className="generation-progress block h-full w-1/2 rounded-full bg-coral" /></div>
        <p className="mt-2 text-[10px] font-semibold text-ink/45">{t("Usually about one minute")}</p>
      </div>
    </Tile>;
    if (!item) return <Tile label={t(kindLabel[kind])} dashed>{empty}</Tile>;
    const name = itemName(item);
    return <Tile label={t(kindLabel[kind])} caption={name} badge={stale ? t("Previous pair") : undefined}>
      <button type="button" onClick={() => onOpen(item.generationId)} className="group absolute inset-0 cursor-zoom-in" aria-label={t("Open the full {style} result", { style: name })}>
        <img src={item.url} alt={t("{style} preview on your photo", { style: name })} className={`size-full object-cover object-top transition duration-500 group-hover:scale-[1.03] ${blur} ${stale ? "opacity-60" : ""}`} />
        <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white/90 text-coral shadow-sm"><ZoomIn className="size-3.5" /></span>
      </button>
    </Tile>;
  };
  const emptyPick = (kind: TryOnKind, label: string) => <button type="button" onClick={() => onPick(kind)} className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center text-ink/50 transition hover:text-coral">
    <span className="grid size-9 place-items-center rounded-full border border-current"><Plus className="size-4" /></span>
    <span className="text-xs font-bold">{t(label)}</span>
  </button>;
  const pairName = view.hair && view.makeup ? `${itemName(view.hair)} + ${itemName(view.makeup)}` : "";
  const combineButton = view.canCombine && pending?.kind !== "combo" && <button type="button" disabled={locked} onClick={onCombine} className="button-primary min-h-10 w-full px-2 text-[11px] leading-tight disabled:cursor-wait disabled:opacity-50 sm:px-3 sm:text-xs"><Layers className="size-4" /> {view.combo ? t("Combine the current pair · 1 preview") : t("Combine these two · 1 preview")}</button>;
  const comboEmpty = view.canCombine
    ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center"><Layers className="size-5 text-ink/40" /><p className="text-xs font-bold leading-5 text-ink/60">{pairName}</p><p className="text-[10px] text-ink/40">{t("1 preview · ~1 min")}</p></div>
    : <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center"><Layers className="size-5 text-ink/30" /><p className="text-xs leading-5 text-ink/45">{t("Try one hairstyle and one makeup look, then combine them in one photo.")}</p></div>;

  const strips = (["hair", "makeup", "combo"] as const).filter((kind) => (showMakeup || kind === "hair") && board.items.filter((item) => item.kind === kind).length > 1);
  const selectedIds = new Set([view.hair?.generationId, view.makeup?.generationId, view.combo?.generationId]);

  return <div id="try-on-preview" className="mt-5 scroll-mt-20 rounded-2xl bg-clay/30 p-3 sm:p-4">
    <div className="relative">
      <div className={`grid gap-2 sm:gap-3 ${showMakeup ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2"}`}>
        <Tile label={t("Original")} caption={t("Your selfie")}><Image src={preview} alt={t("Original selfie")} fill sizes="(min-width: 1024px) 22vw, 45vw" className={`object-cover object-top transition ${blur}`} unoptimized /></Tile>
        {resultTile("hair", view.hair, emptyPick("hair", "Choose a hairstyle"))}
        {showMakeup && resultTile("makeup", view.makeup, emptyPick("makeup", "Choose a makeup look"))}
        {showMakeup && <div className="flex flex-col">
          {resultTile("combo", view.combo, comboEmpty, view.comboStale)}
          {combineButton && <div className="mt-2">{combineButton}</div>}
        </div>}
      </div>
      {hasResults && !photosVisible && !revealed && <button type="button" onClick={() => setRevealed(true)} className="absolute inset-0 z-10 m-auto h-fit w-fit rounded-full bg-white/95 px-4 py-2 text-xs font-bold shadow-lg">{t("Reveal photos")}</button>}
    </div>

    {strips.length > 0 && <div className="mt-4 space-y-2 border-t border-ink/10 pt-3">
      <p className="text-xs text-ink/45">{t("Tried on this selfie. Tap one to put it back on the board; it doesn't use a preview.")}</p>
      {strips.map((kind) => <div key={kind} className="flex items-center gap-2">
        <span className="w-20 shrink-0 text-xs font-bold text-ink/55">{t(kindLabel[kind])}</span>
        <div className="flex gap-2 overflow-x-auto pb-1">{board.items.filter((item) => item.kind === kind).map((item) => {
          const active = selectedIds.has(item.generationId);
          return <button key={item.generationId} type="button" onClick={() => onSelect(item.generationId)} aria-pressed={active} aria-label={t("Show {style} on the board", { style: itemName(item) })} title={itemName(item)} className={`relative size-12 shrink-0 overflow-hidden rounded-lg border-2 transition ${active ? "border-coral" : "border-transparent opacity-75 hover:opacity-100"}`}>
            <img src={item.url} alt="" className={`size-full object-cover object-top ${blur}`} />
          </button>;
        })}</div>
      </div>)}
    </div>}

    {hasResults && <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink/10 pt-3 text-xs font-bold">
      <span className="font-normal text-ink/45">{t("Tap a photo for zoom, comparison and step-by-step advice.")}</span>
      <Link href="/looks" className="inline-flex min-h-9 items-center gap-1.5 text-coral hover:text-ink"><Users className="size-3.5" /> {t("Ask friends to help me choose")}</Link>
    </div>}
  </div>;
}

function Tile({ label, caption, badge, dashed, children }: { label: string; caption?: string; badge?: string; dashed?: boolean; children: React.ReactNode }) {
  return <figure className="min-w-0">
    <div className={`relative aspect-[4/5] overflow-hidden rounded-xl ${dashed ? "border border-dashed border-ink/20 bg-white/60" : "bg-ink/[.06]"}`}>
      {children}
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-ink/75 px-2.5 py-1 text-[10px] font-bold tracking-wider text-white backdrop-blur">{label}</span>
      {badge && <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-butter px-2.5 py-1 text-[10px] font-bold text-ink/70">{badge}</span>}
    </div>
    {caption && <figcaption className="mt-1.5 truncate text-xs font-bold text-ink/70" title={caption}>{caption}</figcaption>}
  </figure>;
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

function ReferenceTransferPanel({ preview, copyHairColor, busy, locked, status, onChoose, onDrop, onCopyHairColor, onGenerate }: { preview?: string; copyHairColor: boolean; busy: boolean; locked: boolean; status?: string; onChoose(): void; onDrop(file?: File): void; onCopyHairColor(value: boolean): void; onGenerate(): void }) {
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
        <button type="button" disabled={!preview || busy || locked} onClick={onGenerate} className="button-primary mt-auto w-full disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{t(status) || t("Try this reference hairstyle")}</button>
        <p className="mt-3 text-center text-xs font-semibold text-ink/45">{t("Uses 1 preview · Usually about one minute")}</p>
        <p className="mt-2 text-center text-xs leading-5 text-ink/40">{t("AI previews can differ from the reference. Your stylist should assess what is achievable with your current hair.")}</p>
      </div>
    </div>
  </section>;
}

function BrowseCatalog({ initialPresentation, generatingStyle, disabled, selectedStyle, onGenerate }: { initialPresentation: Presentation; generatingStyle?: StarterHairstyleSlug; disabled: boolean; selectedStyle?: string; onGenerate(style: StarterHairstyleSlug): void }) {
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
      return <button type="button" key={style.slug} disabled={disabled} onClick={() => onGenerate(style.slug)} className={`group w-[42%] shrink-0 snap-start overflow-hidden rounded-2xl border bg-white text-left transition hover:-translate-y-0.5 hover:border-coral/55 hover:shadow-[0_12px_30px_rgba(224,102,78,.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-wait disabled:hover:translate-y-0 sm:w-40 ${isSelected ? "border-coral ring-1 ring-coral/20" : "border-ink/10"}`} aria-label={t("Generate a {style} preview. Uses one preview and usually takes about one minute.", { style: t(style.name) })}>
        <div className="relative aspect-square overflow-hidden bg-clay"><Image src={style.previewImage} alt={t("AI catalog preview: {style}", { style: t(style.name) })} fill sizes="160px" className="object-cover transition duration-500 group-hover:scale-[1.035]" />{isGenerating && <span className="absolute inset-0 grid place-items-center bg-ink/45 text-white"><LoaderCircle className="size-5 animate-spin" /></span>}{isSelected && !isGenerating && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-coral text-white shadow-sm"><Check className="size-3.5" /></span>}</div>
        <div className="p-3"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{t(style.name)}</h3><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-ink/40">{t(style.category)}</p><span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-coral">{isGenerating ? t("Generating…") : isSelected ? t("Preview shown") : t("Try this style")}</span><span className="mt-1 block text-[9px] text-ink/35">{t("1 preview · ~1 min")}</span></div>
      </button>;
    })}</div><p className="mt-1 text-xs leading-5 text-ink/40">{t("AI catalog previews use fictional models. Female and Male organize the visual collection; any style can still be tried on your photo.")}</p>
  </section>;
}

function AnalysisResult({ analysis, preferences, generatingStyle, disabled, selectedStyle, onGenerate }: { analysis: LookAnalysis; preferences: AdvisorPreferences; generatingStyle?: StarterHairstyleSlug; disabled: boolean; selectedStyle?: string; onGenerate(style: StarterHairstyleSlug): void }) {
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
      return <button type="button" disabled={disabled || !styleSlug} onClick={() => { if (styleSlug) onGenerate(styleSlug); }} className="group flex overflow-hidden rounded-2xl border border-transparent bg-clay/45 text-left transition hover:-translate-y-0.5 hover:border-coral/55 hover:bg-coral/[.06] hover:shadow-[0_16px_40px_rgba(224,102,78,.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-wait disabled:hover:translate-y-0" key={styleSlug ?? item.name} aria-label={t("Generate a {style} preview. Uses one preview and usually takes about one minute.", { style: t(catalogStyle?.name ?? item.name) })}>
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
