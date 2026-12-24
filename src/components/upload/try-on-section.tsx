"use client";

/* eslint-disable @next/next/no-img-element -- R2 result URLs are private, short-lived signatures and must bypass the image optimizer cache. */

import Image from "next/image";
import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, ImageUp, Layers, LoaderCircle, RotateCcw, Scissors, Sparkles, Users, X, ZoomIn } from "lucide-react";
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
/** What this photo can try: still being decided, hairstyles only, or makeup and hairstyles. */
export type TryOnOptions = "checking" | "hair" | "all";

export const makeupPreviewImage = (slug: string) => `/images/makeup/${slug}-v1.webp`;

/** Try looks on the user's own photo: the board with the results, then the looks to choose from. */
export function TryOnSection(props: {
  analysis?: LookAnalysis;
  /** The report's hairstyles belong to the options shown now; false after the user switched to the other advice set. */
  hairAdviceFits: boolean;
  options: TryOnOptions;
  presentation: Presentation;
  /** The board was restored from an earlier visit. */
  returning: boolean;
  preview: string;
  photosVisible: boolean;
  mode: DiscoveryMode;
  busy: boolean;
  analyzing: boolean;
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
  onRemoveFromBoard(kind: TryOnKind): void;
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
  const locked = props.busy || props.generationInProgress;
  const showMakeup = props.options === "all";
  const view = boardView(props.board);
  const pick = (kind: TryOnKind) => {
    props.onKindChange(kind);
    requestAnimationFrame(() => document.getElementById("try-on-picker")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const waiting = props.analyzing && !analysis;
  return <div id="try-on" className="mt-3 scroll-mt-20">
    <TryOnBoard {...props} showMakeup={showMakeup} locked={locked} onPick={pick} />
    {props.error && <div role="alert" className="mt-4 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">
      <p>{t(props.error)}</p>
      {props.needsCredits && <p className="mt-2"><Link href="/pricing" className="font-bold text-coral underline underline-offset-2">{t("Buy a credit pack")}</Link><span className="text-ink/60">{" · "}{t("After paying you come back here, with your selfie and previews kept.")}</span></p>}
    </div>}

    {props.options !== "checking" && <section id="try-on-picker" aria-label={t("Choose what to try on")} className="mt-4 scroll-mt-20 rounded-[1.6rem] bg-white p-4 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-7">
      {showMakeup && <div className="mb-6">
        <h2 className="font-display text-2xl leading-tight tracking-tight">{view.makeup || view.hair ? t("Want to try another one?") : t("What would you like to try?")}</h2>
        <p className="mt-0.5 text-sm text-ink/65">{t("Choose makeup or hairstyles, then pick a look below.")}</p>
        <div className="mt-3 grid grid-cols-2 gap-3" role="group" aria-label={t("Choose what to try on")}>
          {([["makeup", "Try makeup", "Your hair stays the same", Sparkles], ["hair", "Try hairstyles", "Your makeup stays the same", Scissors]] as const).map(([value, label, note, Icon]) => {
            const active = props.kind === value;
            return <button key={value} type="button" onClick={() => props.onKindChange(value)} aria-pressed={active} className={`group flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:px-4 ${active ? "border-coral bg-coral/[.08]" : "border-ink/25 bg-white shadow-[0_3px_0_rgba(53,43,35,.12)] hover:border-coral"}`}>
              <span className={`hidden size-10 shrink-0 place-items-center rounded-full sm:grid ${active ? "bg-coral text-white" : "bg-clay/70 text-ink"}`}><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-base font-bold leading-6">{t(label)}</span><span className="block text-xs leading-5 text-ink/65">{t(note)}</span></span>
              {active ? <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-coral" /> : <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-ink/60 transition group-hover:translate-x-0.5 group-hover:text-coral" />}
            </button>;
          })}
        </div>
      </div>}
      {waiting && <p className="mb-4 rounded-xl bg-sage/10 px-4 py-3 text-xs leading-5 text-ink/65">{t("Choose any look you like now. Personal recommendations appear here when the analysis finishes.")}</p>}

      {props.kind === "makeup" && showMakeup ? <MakeupPicker analysis={analysis} generating={props.generatingMakeup} disabled={locked || !props.uploadedKey} selected={view.makeup?.makeupSlug as MakeupLookSlug | undefined} onGenerate={props.onGenerateMakeup} /> : <div>
        <HairMethodSwitch mode={mode} busy={locked} hasReport={Boolean(analysis) && props.hairAdviceFits} onRecommend={props.onRecommend} onBrowse={props.onBrowse} onReference={props.onReference} />
        {mode === "recommend" && analysis && <>
          <AnalysisResult analysis={analysis} preferences={props.analysisPreferences} generatingStyle={props.generatingStyle} disabled={locked} selectedStyle={view.hair?.styleSlug} onGenerate={props.onGenerate} />
          <details className="mt-5 rounded-2xl border border-ink/10 px-4 py-3" open={props.preferencesChanged || undefined}>
            <summary className="cursor-pointer text-sm font-bold">{t("Adjust hairstyle preferences (optional)")}</summary>
            <AdvisorPreferenceFields disabled={locked || props.analyzing} value={props.preferences} onChange={props.onPreferencesChange} />
            {props.preferencesChanged && <button type="button" disabled={locked || props.analyzing} onClick={props.onUpdateReport} className="button-secondary mt-4 disabled:opacity-50">{t("Update the report with these preferences")}</button>}
            {props.preferencesChanged && <p className="mt-2 text-xs text-ink/60">{t("Uses 1 of today's analyses.")}</p>}
          </details>
        </>}
        {mode === "browse" && <BrowseCatalog key={props.presentation} initialPresentation={props.presentation} generatingStyle={props.generatingStyle} disabled={locked || !props.uploadedKey} selectedStyle={view.hair?.styleSlug} onGenerate={props.onGenerate} />}
        {mode === "reference" && props.uploadedKey && <ReferenceTransferPanel preview={props.referencePreview} copyHairColor={props.copyHairColor} busy={props.referenceBusy} locked={locked} status={props.referenceStatus} onChoose={props.onChooseReference} onDrop={props.onDropReference} onCopyHairColor={props.onCopyHairColor} onGenerate={props.onGenerateReference} />}
      </div>}
    </section>}
  </div>;
}

/** Display name of a board result in the current language. */
function useItemName() {
  const { t, locale } = useI18n();
  return (item: Pick<BoardItem, "name" | "nameZh">) => locale === "zh" && item.nameZh ? item.nameZh : t(item.name);
}

const KIND_LABEL: Record<BoardKind, string> = { hair: "Hairstyle", makeup: "Makeup", combo: "Hairstyle + makeup" };
const NEW_TITLE: Record<TryOnKind, string> = { hair: "Your new hairstyle", makeup: "Your new makeup" };
const GUIDE_LABEL: Record<TryOnKind, string> = { hair: "See what to tell your stylist", makeup: "See how to do this makeup" };
const AGAIN_LABEL: Record<TryOnKind, string> = { hair: "Try another hairstyle", makeup: "Try another makeup look" };

/**
 * The try-on board. One hairstyle or one makeup look is a complete result (original → result);
 * only when both are shown does it become makeup + hairstyle = combined, and combining stays optional.
 * There is one main button, and it always names the next useful thing to do.
 */
function TryOnBoard({ options, returning, preview, photosVisible, board, pending, showMakeup, locked, busy, quotaRefreshKey, onSelectBoard, onRemoveFromBoard, onOpenResult, onCombine, onPick, kind }: {
  options: TryOnOptions; returning: boolean; preview: string; photosVisible: boolean; board: BoardState; pending?: PendingTryOn; showMakeup: boolean; locked: boolean; busy: boolean; quotaRefreshKey: string; kind: TryOnKind;
  onSelectBoard(generationId: string): void; onRemoveFromBoard(kind: TryOnKind): void; onOpenResult(generationId: string): void; onCombine(): void; onPick(kind: TryOnKind): void;
}) {
  const { t } = useI18n();
  const itemName = useItemName();
  const [revealed, setRevealed] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  // Set once the user says one kind is enough, so the other is not suggested again for this selfie.
  const [oneIsEnough, setOneIsEnough] = useState(false);
  const all = boardView(board);
  const hair = all.hair, makeup = showMakeup ? all.makeup : undefined, combo = showMakeup ? all.combo : undefined;
  const hasHair = Boolean(hair) || pending?.kind === "hair", hasMakeup = showMakeup && (Boolean(makeup) || pending?.kind === "makeup");
  const both = hasHair && hasMakeup, any = hasHair || hasMakeup;
  const one: TryOnKind = hasMakeup ? "makeup" : "hair", other: TryOnKind = one === "makeup" ? "hair" : "makeup";
  const single = one === "makeup" ? makeup : hair;
  const fresh = Boolean(both && combo && !all.comboStale && !all.canCombine);
  const blur = photosVisible || revealed ? "" : "scale-105 blur-xl";
  const checking = options === "checking";

  const original = <Tile label={t("Original")}><Image src={preview} alt={t("Original selfie")} fill sizes="(min-width: 1024px) 22vw, 45vw" className={`object-cover object-top transition ${blur}`} unoptimized /></Tile>;
  const generating = (name: string) => <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,rgba(242,222,163,.75),rgba(233,223,211,.92)_58%,rgba(247,244,237,.98))] px-3 text-center" role="status" aria-live="polite" aria-label={t("Generating {style} preview", { style: name })}>
    <span className="grid size-10 place-items-center rounded-full bg-coral text-white"><LoaderCircle className="size-5 animate-spin" /></span>
    <p className="mt-3 text-sm font-bold leading-5">{name}</p>
    <div className="mt-3 h-1.5 w-3/4 max-w-40 overflow-hidden rounded-full bg-white/80"><span className="generation-progress block h-full w-1/2 rounded-full bg-coral" /></div>
    <p className="mt-2 text-[11px] font-semibold text-ink/60">{t("Usually about one minute")}</p>
  </div>;
  const photo = (item: BoardItem) => <button type="button" onClick={() => onOpenResult(item.generationId)} className="group absolute inset-0 cursor-zoom-in" aria-label={t("Open the full {style} result", { style: itemName(item) })}>
    <img src={item.url} alt={t("{style} preview on your photo", { style: itemName(item) })} className={`size-full object-cover object-top transition duration-500 group-hover:scale-[1.03] ${blur}`} />
  </button>;
  /** The large result on the right, with a switch to the original for comparing in place. */
  const large = (item: BoardItem, badge?: string) => <Tile wide label={itemName(item)} badge={badge} compare={<button type="button" onClick={() => setShowOriginal((value) => !value)} aria-pressed={showOriginal} className="absolute bottom-2 right-2 z-10 min-h-11 rounded-full bg-white/95 px-4 text-xs font-bold shadow-sm">{showOriginal ? t("Show the result") : t("Show the original")}</button>}>
    {showOriginal ? <Image src={preview} alt={t("Original selfie")} fill sizes="(min-width: 1024px) 30vw, 90vw" className={`object-cover object-top ${blur}`} unoptimized /> : <>{photo(item)}<ZoomIn aria-hidden="true" className="pointer-events-none absolute right-3 top-3 size-7 rounded-full bg-white/90 p-1.5 text-coral shadow-sm" /></>}
  </Tile>;
  const small = (slot: TryOnKind, item?: BoardItem) => pending?.kind === slot ? <Tile label={t(KIND_LABEL[slot])}>{generating(pending.name)}</Tile>
    : item && <Tile label={itemName(item)} compare={<button type="button" disabled={locked} onClick={() => { onRemoveFromBoard(slot); setOneIsEnough(true); setShowOriginal(false); }} aria-label={t("Take {style} off the board", { style: itemName(item) })} className="absolute right-1.5 top-1.5 z-10 inline-flex min-h-11 items-center gap-1 rounded-full bg-white/90 px-3 text-xs font-bold shadow-sm disabled:opacity-50"><X className="size-3.5" /> {t("Remove")}</button>}>{photo(item)}</Tile>;
  const choice = (slot: TryOnKind, title: string, note: string) => <button type="button" disabled={busy} onClick={() => onPick(slot)} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-coral bg-coral/[.07] px-3 text-center transition hover:bg-coral/[.14] disabled:opacity-60 sm:aspect-[4/5]">
    {slot === "makeup" ? <Sparkles className="size-6 text-coral" /> : <Scissors className="size-6 text-coral" />}<span className="mt-1 font-display text-xl font-bold sm:text-2xl">{t(title)}</span><span className="text-xs text-ink/65">{t(note)}</span>
  </button>;
  const caption = (label: string) => <p className="mt-2 text-center text-sm font-bold leading-5 sm:text-base">{t(label)}</p>;
  const sign = (text: string, className = "") => <span aria-hidden="true" className={`text-center text-2xl text-ink/55 ${className}`}>{text}</span>;

  const main = (label: string, onClick: () => void, icon?: React.ReactNode) => <button type="button" disabled={locked} onClick={onClick} className="button-primary button-main w-full shrink-0 disabled:cursor-wait disabled:opacity-60 sm:w-auto">{icon}{label}</button>;
  const link = "inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-coral transition-colors hover:text-ink disabled:opacity-50";
  const text = (label: string, onClick: () => void) => <button type="button" disabled={locked} onClick={onClick} className={link}>{label}</button>;
  const ask = <Link href="/looks" className={link}><Users className="size-4" /> {t("Ask friends to help me choose")}</Link>;

  let title: string, actions: React.ReactNode;
  if (checking) { title = t("Getting your photo ready…"); actions = null; }
  else if (pending) { title = t("Making your preview"); actions = <p className="text-sm text-ink/60">{t("About one minute. A failed preview is refunded automatically.")}</p>; }
  else if (!any) {
    title = showMakeup ? t("What would you like to try first?") : t("Choose a hairstyle and see it on you");
    actions = showMakeup ? <p className="text-sm text-ink/60">{t("Trying just one is fine. Pick whichever you want.")}</p> : main(t("See the hairstyles"), () => onPick("hair"));
  } else if (!both && single) {
    title = t(NEW_TITLE[one]);
    actions = <>{main(t(GUIDE_LABEL[one]), () => onOpenResult(single.generationId))}{text(t(AGAIN_LABEL[one]), () => onPick(one))}{ask}</>;
  } else if (fresh && combo) {
    title = returning ? t("Welcome back. Here is your new look") : t("Your new look is ready");
    actions = <>{main(t("See how to get this look"), () => onOpenResult(combo.generationId))}{text(t("Try another look"), () => onPick(kind))}{ask}</>;
  } else {
    title = t("You have tried makeup and a hairstyle");
    actions = <>{main(combo ? t("Combine the current pair · 1 preview") : t("Combine them in one photo · 1 preview"), onCombine, <Layers className="size-4" />)}{makeup && text(t("Makeup steps only"), () => onOpenResult(makeup.generationId))}{hair && text(t("Haircut guide only"), () => onOpenResult(hair.generationId))}</>;
  }

  const kinds = (["makeup", "hair", "combo"] as const).filter((item) => showMakeup || item === "hair");
  // A kind is listed when it has something that is not on the board right now.
  const shown = new Set([hair?.generationId, makeup?.generationId, both ? combo?.generationId : undefined]);
  const strips = kinds.filter((item) => board.items.some((result) => result.kind === item && !shown.has(result.generationId)));

  return <section id="try-on-preview" aria-labelledby="try-on-heading" className="scroll-mt-20 rounded-[1.6rem] bg-white p-4 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-6">
    <div className="flex flex-col gap-x-6 gap-y-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0"><h2 id="try-on-heading" className="font-display text-2xl leading-tight tracking-tight sm:text-3xl">{title}</h2><QuotaNotice compact refreshKey={quotaRefreshKey} /></div>
      {/* On phones the photos come first, so the same actions are repeated under them instead. */}
      <div className="hidden flex-row-reverse flex-wrap items-center justify-end gap-x-5 gap-y-2 sm:flex lg:justify-start">{actions}</div>
    </div>

    <div className="relative mt-4">
      {checking ? <div role="status" className="mx-auto grid max-w-xl grid-cols-2 gap-3">{original}<div className="grid aspect-[4/5] place-items-center rounded-2xl bg-clay/45 text-center text-sm text-ink/60"><span><LoaderCircle className="mx-auto mb-3 size-6 animate-spin text-coral" />{t("Choosing what suits this photo…")}</span></div></div>
        : !any ? (showMakeup
          ? <div className="mx-auto grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3"><div className="hidden sm:block">{original}</div>{choice("makeup", "Try makeup", "Your hair stays the same")}{choice("hair", "Try hairstyles", "Your makeup stays the same")}</div>
          : <div className="mx-auto grid max-w-xl grid-cols-2 gap-3">{original}{choice("hair", "Choose a hairstyle", "The result appears here")}</div>)
        : !both ? <div className="mx-auto grid max-w-2xl items-center gap-2 sm:grid-cols-[1fr_1.5rem_1.35fr]">
            <div className="hidden sm:block">{original}</div>{sign("→", "hidden sm:block")}
            {pending?.kind === one ? <Tile label={t(KIND_LABEL[one])}>{generating(pending.name)}</Tile> : single && large(single)}
          </div>
        : <div className="mx-auto grid max-w-4xl grid-cols-[1fr_1rem_1fr] items-center gap-2 sm:grid-cols-[1fr_1.5rem_1fr_1.5rem_1.45fr]">
            <div className="min-w-0">{small("makeup", makeup)}{caption("Selected makeup")}</div>{sign("+")}<div className="min-w-0">{small("hair", hair)}{caption("Selected hairstyle")}</div>{sign("=", "hidden sm:block")}
            <div className={`col-span-3 sm:order-none sm:col-span-1 ${combo || pending?.kind === "combo" ? "order-first" : ""}`}>
              {pending?.kind === "combo" ? <Tile label={t(KIND_LABEL.combo)}>{generating(pending.name)}</Tile>
                : combo ? large(combo, fresh ? undefined : t("Previous pair"))
                : <div className="grid place-content-center rounded-2xl bg-clay/45 px-4 py-6 text-center sm:aspect-[4/5]"><Layers className="mx-auto mb-2 size-6 text-ink/50" /><p className="text-sm font-bold">{t("Combine them (optional)")}</p><p className="mt-1 text-xs leading-5 text-ink/65">{t("Only if you want to see both in one photo.")}</p></div>}
              {caption("Makeup and hairstyle combined")}
            </div>
          </div>}
      {any && !photosVisible && !revealed && <button type="button" onClick={() => setRevealed(true)} className="absolute inset-0 z-20 m-auto h-fit w-fit rounded-full bg-white/95 px-4 py-3 text-xs font-bold shadow-lg">{t("Reveal photos")}</button>}
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-center sm:hidden">{actions}</div>

    {showMakeup && any && !both && !pending && !oneIsEnough && <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-2xl bg-ivory px-4 py-2.5 text-sm">
      <span>{other === "hair" ? t("Curious about a new hairstyle too?") : t("Curious about new makeup too?")}</span>
      <button type="button" disabled={locked} onClick={() => onPick(other)} className="min-h-11 rounded-full border border-ink px-4 text-xs font-bold transition hover:bg-ink hover:text-ivory disabled:opacity-50">{other === "hair" ? t("Try hairstyles") : t("Try makeup")}</button>
      <button type="button" onClick={() => setOneIsEnough(true)} className="min-h-11 text-xs text-ink/65 underline-offset-2 hover:underline">{one === "makeup" ? t("No thanks, just makeup") : t("No thanks, just the hairstyle")}</button>
    </div>}

    {strips.length > 0 && <div className="mt-5 border-t border-ink/10 pt-4">
      <h3 className="text-base font-bold">{t("Looks you have tried")}</h3>
      <p className="mt-0.5 text-sm text-ink/65">{t("Tap one to switch to it. It doesn't use a preview.")}</p>
      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-4">{strips.map((item) => <div key={item} className="min-w-0 max-w-full">
        <p className="mb-1.5 text-sm font-bold text-ink/70">{t(KIND_LABEL[item])}</p>
        <div className="flex gap-2.5 overflow-x-auto pb-2">{board.items.filter((result) => result.kind === item).map((result) => {
          const active = shown.has(result.generationId);
          return <button key={result.generationId} type="button" disabled={locked} onClick={() => { onSelectBoard(result.generationId); setShowOriginal(false); }} aria-pressed={active} aria-label={t("Show {style} on the board", { style: itemName(result) })} title={itemName(result)} className={`group flex w-24 shrink-0 flex-col overflow-hidden rounded-xl border-2 bg-white text-center transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coral disabled:cursor-wait disabled:opacity-60 ${active ? "border-coral" : "border-ink/20 enabled:cursor-pointer enabled:hover:border-coral"}`}>
            <span className="block aspect-square w-full overflow-hidden bg-ink/[.06]"><img src={result.url} alt="" className={`size-full object-cover object-top ${blur}`} /></span>
            <span className="line-clamp-2 flex-1 px-1.5 pt-1.5 text-xs font-bold leading-4">{itemName(result)}</span>
            <span className={`m-1.5 inline-flex min-h-7 items-center justify-center gap-1 rounded-lg text-xs font-bold ${active ? "text-coral" : "bg-clay/70 text-ink transition group-enabled:group-hover:bg-coral group-enabled:group-hover:text-white"}`}>{active ? <><Check className="size-3.5" />{t("Showing")}</> : t("Use this")}</span>
          </button>;
        })}</div>
      </div>)}</div>
    </div>}
  </section>;
}

function Tile({ label, badge, wide, compare, children }: { label: string; badge?: string; wide?: boolean; compare?: React.ReactNode; children: React.ReactNode }) {
  // On the large result the name shares the bottom edge with the "show the original" button.
  const width = wide ? "max-w-[46%]" : "max-w-[calc(100%-1rem)]";
  return <figure className="relative aspect-[4/5] min-w-0 overflow-hidden rounded-2xl bg-ink/[.06]">
    {children}
    <figcaption className={`pointer-events-none absolute bottom-2 left-2 ${width} truncate rounded-full bg-ink/85 px-3 py-1 text-[11px] font-bold text-white`} title={label}>{label}</figcaption>
    {badge && <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-butter px-3 py-1 text-[11px] font-bold text-ink/80">{badge}</span>}
    {compare}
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
  return <div id="makeup-picker" className="scroll-mt-20">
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
