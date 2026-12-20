"use client";
import { useI18n, useLocalizedFetch } from "@/components/i18n-provider";

/* eslint-disable @next/next/no-img-element -- private signed R2 URLs must bypass the public image optimizer cache. */

import Link from "@/components/localized-link";
import { useLocalizedRouter as useRouter } from "@/components/localized-link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, Download, Expand, FileDown, ImagePlus, LoaderCircle, Minus, Package, Plus, RotateCcw, Scissors, Sparkles, X } from "lucide-react";
import type { SalonGuide } from "@/lib/hairstyles/salon-guides";
import { ShareControls } from "@/components/results/share-controls";
import { QuotaNotice } from "@/components/results/quota-notice";
import { DeleteMediaButton } from "@/components/privacy-controls";
import { PreviewQuality } from "@/components/results/preview-quality";

type ResultView = { id: string; view: "front" | "side"; url: string; sourceUrl?: string };
type ResultData = {
  generationId: string;
  status: string;
  kind?: "hair" | "makeup" | "combo";
  style: { slug: string; name: string; nameZh?: string };
  source: { width?: number; height?: number };
  sourceUrl?: string;
  reference?: { url: string };
  views: ResultView[];
  guide?: SalonGuide;
  makeup?: MakeupGuide;
};
type MakeupTips = { base: string; brows: string; eyes: string; cheeks: string; lips: string };
type MakeupGuide = { name: string; summary: string; steps: Array<{ area: keyof MakeupTips; label: string; detail: string }>; personalTips?: MakeupTips };

const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 10 * 1024 * 1024;

async function errorMessage(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : fallback;
}

export function ResultDetail({ generationId }: { generationId: string }) {
  const fetch = useLocalizedFetch();
  const { t, locale } = useI18n();
  const router = useRouter();
  const sideInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const [data, setData] = useState<ResultData>();
  const [activeView, setActiveView] = useState<"front" | "side">("front");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sideBusy, setSideBusy] = useState(false);
  const [sideStatus, setSideStatus] = useState("");
  const [error, setError] = useState<string>();

  const fetchResult = useCallback(async () => {
    const response = await fetch(`/api/generations/${generationId}`, { cache: "no-store" });
    if (response.status === 401) { router.push(`/sign-in?redirect_url=${encodeURIComponent(window.location.href)}`); return undefined; }
    if (!response.ok) throw new Error(await errorMessage(response, t("Could not load this result")));
    return await response.json() as ResultData;
  }, [generationId, router, t, fetch]);

  useEffect(() => {
    let cancelled = false;
    void fetchResult().then((result) => { if (!cancelled && result) setData(result); }).catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : t("Could not load this result")); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fetchResult, t]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setLightboxOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", closeOnEscape); };
  }, [lightboxOpen]);

  const active = data?.views.find((view) => view.view === activeView) ?? data?.views[0];

  function openLightbox() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLightboxOpen(true);
  }

  function changeZoom(next: number) {
    const value = Math.min(4, Math.max(.75, next));
    setZoom(value);
    if (value <= 1) setPan({ x: 0, y: 0 });
  }

  async function addSidePhoto(file?: File) {
    if (!file || sideBusy) return;
    setError(undefined);
    if (!acceptedTypes.includes(file.type)) return setError(t("Choose a JPG, PNG or WebP side photo."));
    if (file.size > maxBytes) return setError(t("The side photo must be smaller than 10 MB."));
    setSideBusy(true);
    setSideStatus("Uploading your side photo…");
    try {
      const bitmap = await createImageBitmap(file);
      const dimensions = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      const authorization = await fetch("/api/r2/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "side", mimeType: file.type, size: file.size }) });
      if (!authorization.ok) throw new Error(await errorMessage(authorization, t("Could not authorize the side upload")));
      const upload = await authorization.json() as { uploadUrl: string; key: string };
      const uploaded = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!uploaded.ok) throw new Error(t("The side photo could not be uploaded. Check the R2 CORS policy."));
      const completed = await fetch("/api/uploads/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "side", key: upload.key, mimeType: file.type, size: file.size, ...dimensions }) });
      if (!completed.ok) throw new Error(await errorMessage(completed, t("Could not save the side photo")));
      setSideStatus("Applying your hairstyle to the side photo. This usually takes about a minute…");
      const generated = await fetch(`/api/generations/${generationId}/side`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadKey: upload.key }) });
      if (!generated.ok) throw new Error(await errorMessage(generated, t("Could not generate the side preview")));
      const result = await generated.json() as ResultView;
      if (!result.id || result.view !== "side" || !result.url) throw new Error(t("The image provider returned no side result"));
      // The POST already saved the result. Display its response without a second
      // request that could fail after a successful, quota-consuming generation.
      setData(current => current ? { ...current, views: [...current.views.filter(view => view.view !== "side"), result] } : current);
      setActiveView("side"); setZoom(1); setPan({ x: 0, y: 0 });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not create the side preview"));
    } finally {
      setSideBusy(false);
      setSideStatus("");
      if (sideInputRef.current) sideInputRef.current.value = "";
    }
  }

  if (loading) return <div className="grid min-h-[70vh] place-items-center"><div className="flex items-center gap-3 text-sm font-semibold text-ink/55"><LoaderCircle className="size-5 animate-spin" /> {" "}{t("Loading your result…")}</div></div>;
  if (!data || error && !active) return <div className="mx-auto max-w-xl px-5 py-24 text-center"><h1 className="font-display text-4xl">{t("Result unavailable")}</h1><p className="mt-4 text-ink/55">{t(error) || t("This result could not be found.")}</p><Link href="/" className="button-primary mt-7">{t("Return home")}</Link></div>;

  const hasSide = data.views.some((view) => view.view === "side");
  const isMakeup = data.kind === "makeup";
  const isCombo = data.kind === "combo";
  const isReferenceTransfer = Boolean(data.reference);
  // Side views only for plain hairstyle results; the salon pack and guide also for combinations, which carry a hairstyle.
  const hairOnly = !isReferenceTransfer && !isMakeup && !isCombo;
  const hasSalonGuide = !isReferenceTransfer && !isMakeup;
  const styleName = locale === "zh" && data.style.nameZh ? data.style.nameZh : t(data.style.name);
  return <><div className="mx-auto max-w-7xl px-5 pb-20 pt-8 sm:px-8 lg:px-12">
    <QuotaNotice refreshKey={String(sideBusy)} />
    <div className="flex flex-col gap-5 lg:flex-row lg:items-end">
      <Link href="/#try-on" className="order-1 inline-flex w-fit items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink/45 transition hover:text-ink focus-visible:text-ink lg:order-2 lg:mb-3 lg:ml-auto"><ArrowLeft className="size-4" /> {" "}{isMakeup || isCombo ? t("Back to the try-on board") : t("Back to styles")}</Link>
      <div className="order-2 lg:order-1"><p className="eyebrow mb-2">{t("YOUR SELECTED LOOK")}</p><h1 className="font-display text-4xl tracking-tight sm:text-5xl">{styleName}</h1></div>
      {hasSalonGuide && <a href={`/api/generations/${generationId}/bundle?locale=${locale}`} className="button-primary order-3 lg:mb-0 lg:ml-3"><Package className="size-4" /> {" "}{t("Download salon pack")}</a>}
    </div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-butter/60 px-4 py-3 text-sm text-ink/70">{t(error)}</p>}

    <div className="mt-7 grid gap-6 lg:grid-cols-[1.35fr_.65fr]">
      <section className="rounded-[1.6rem] bg-white p-4 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex rounded-full bg-clay/60 p-1"><ViewTab active={activeView === "front"} onClick={() => { setActiveView("front"); setZoom(1); }}>{t("Front")}</ViewTab>{hairOnly && <ViewTab active={activeView === "side"} disabled={!hasSide} onClick={() => { setActiveView("side"); setZoom(1); }}>{t("Side")}</ViewTab>}</div>{active && <a className="inline-flex items-center gap-2 text-sm font-bold text-coral hover:text-ink" href={`/api/generations/${generationId}/download?resultId=${encodeURIComponent(active.id)}`}><Download className="size-4" /> {" "}{t("Download this view (JPG)")}</a>}</div>
        {active ? <button type="button" onClick={openLightbox} className="group relative h-[min(68vh,720px)] min-h-[420px] w-full cursor-zoom-in overflow-hidden rounded-[1.2rem] bg-ink/[.06]" aria-label={t("Open image in full-screen viewer")}><img src={active.url} alt={t("{style} {view} preview", { style: styleName, view: t(active.view === "front" ? "Front" : "Side") })} className="size-full object-contain object-center" /><span className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-ink shadow-sm backdrop-blur transition group-hover:bg-coral group-hover:text-white"><Expand className="size-3.5" /> {" "}{t("Open full screen")}</span></button> : <div className="grid min-h-[420px] place-items-center rounded-[1.2rem] bg-clay/40 text-sm text-ink/45">{t("No image is available.")}</div>}

        {active && <ShareControls key={active.id} generationId={generationId} resultId={active.id} />}
        {active && <PreviewQuality key={`quality-${active.id}`} generationId={generationId} resultId={active.id} sourceUrl={active.view === "front" ? data.sourceUrl : active.sourceUrl} resultUrl={active.url} />}
        <div className="mt-6 border-t border-ink/10 pt-5"><DeleteMediaButton scope="generation" id={generationId} onDeleted={() => router.push("/looks")} /></div>
        {hairOnly && <div className="mt-6 border-t border-ink/10 pt-6">
          <input ref={sideInputRef} type="file" aria-label={t("Upload a real side photo")} accept={acceptedTypes.join(",")} className="sr-only" onChange={(event) => void addSidePhoto(event.target.files?.[0])} />
          <div className="flex flex-col justify-between gap-4 rounded-2xl bg-clay/45 p-5 sm:flex-row sm:items-center"><div><p className="font-bold">{hasSide ? t("Replace the side view") : t("Add a side-photo preview")}</p><p className="mt-1 max-w-xl text-sm leading-6 text-ink/50">{t("Upload a real side photo and we’ll apply this hairstyle from the same angle. Optional, but more useful for your stylist.")}</p></div><button type="button" disabled={sideBusy} onClick={() => sideInputRef.current?.click()} className="button-secondary shrink-0 disabled:cursor-wait disabled:opacity-60">{sideBusy ? <LoaderCircle className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}{sideBusy ? t("Creating side view…") : hasSide ? t("Replace photo") : t("Add side photo")}</button></div>
          {sideBusy && <p role="status" aria-live="polite" className="mt-3 flex items-center gap-2 text-sm leading-6 text-ink/60"><LoaderCircle className="size-4 shrink-0 animate-spin" />{t(sideStatus)}</p>}
        </div>}
      </section>

      {isMakeup ? <MakeupSteps guide={data.makeup} /> : <div className="space-y-6">{isCombo && <MakeupSteps guide={data.makeup} />}<aside className="rounded-[1.6rem] bg-ink p-6 text-ivory shadow-[0_24px_70px_rgba(53,43,35,.14)] sm:p-7">
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("SALON GUIDE")}</p><h2 className="mt-2 font-display text-3xl">{t("What to ask for")}</h2></div><span className="grid size-10 place-items-center rounded-full bg-white/10"><Scissors className="size-4" /></span></div>
        <p className="mt-4 rounded-xl bg-white/10 p-3 text-xs leading-6">{t(data.guide?.personalized ? "Photo-based discussion plan · Confirm with your stylist" : "General style reference · No personal feasibility assessment")}</p>
        {data.guide?.assessment && <section className="mt-5 rounded-xl border border-white/15 p-4"><h3 className="font-bold">{data.guide.assessment.title}</h3><ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-6 text-ivory/75">{data.guide.assessment.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul><p className="mt-3 text-xs leading-5 text-ivory/55">{data.guide.assessment.limitations}</p></section>}
        {data.guide ? <><p className="mt-5 text-sm leading-6 text-ivory/65">{t(data.guide.overview)}</p><div className="mt-6 space-y-5">{data.guide.instructions.map((item) => <div key={`${item.label}:${item.detail}`}><p className="text-xs font-bold uppercase tracking-wider text-ivory/40">{t(item.label)}</p><p className="mt-1 text-sm leading-6 text-ivory/80">{t(item.detail)}</p></div>)}</div><div className="mt-7 grid grid-cols-2 gap-3 border-t border-white/10 pt-5"><div><p className="text-xs text-ivory/40">{t("General styling estimate")}</p><p className="mt-1 font-bold">~{data.guide.dailyStylingMinutes} {" "}{t("minutes")}</p></div><div><p className="text-xs text-ivory/40">{t("General maintenance estimate")}</p><p className="mt-1 font-bold">{t("Every")}{" "}{data.guide.maintenanceWeeks} {" "}{t("weeks")}</p></div></div><div className="mt-6 rounded-xl bg-white/[.07] p-4 text-xs leading-5 text-ivory/55"><Check className="mr-1 inline size-3.5 text-sage" /> {" "}{t("AI reference only. Your stylist should adjust measurements after assessing your actual hair.")}</div><a href={`/api/generations/${generationId}/guide?locale=${locale}`} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-bold transition hover:bg-white hover:text-ink"><FileDown className="size-4" /> {" "}{t("Download guide PDF")}</a></> : data.reference ? <><p className="mt-5 text-sm leading-6 text-ivory/60">{t("This result transferred the hairstyle from your reference photo. A technical salon guide will require a later feasibility analysis.")}</p><div className="mt-5 overflow-hidden rounded-xl bg-white/10"><img src={data.reference.url} alt={t("Uploaded hairstyle reference")} className="max-h-72 w-full object-contain" /></div><p className="mt-3 text-xs leading-5 text-ivory/45">{t("The transfer aims to copy the hairstyle. Compare facial details with your own photo.")}</p></> : <p className="mt-5 text-sm text-ivory/60">{t("The salon guide is unavailable for this style.")}</p>}
      </aside></div>}
    </div>
  </div>
  {lightboxOpen && active && createPortal(<div role="dialog" aria-modal="true" aria-label={t("{style} full-screen image viewer", { style: styleName })} className="fixed left-0 top-0 z-[100] flex h-dvh w-screen flex-col overflow-hidden bg-[#11110f] text-white">
    <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 sm:px-6"><div><p className="text-xs font-bold uppercase tracking-wider text-white/45">{active.view} {" "}{t("preview")}</p><p className="font-bold">{styleName}</p></div><div className="flex items-center gap-2"><a href={`/api/generations/${generationId}/download?resultId=${encodeURIComponent(active.id)}`} className="hidden items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs font-bold hover:bg-white hover:text-ink sm:inline-flex"><Download className="size-4" /> {" "}{t("Download JPG")}</a><button type="button" onClick={() => setLightboxOpen(false)} aria-label={t("Close full-screen viewer")} className="grid size-10 place-items-center rounded-full bg-white/10 hover:bg-white hover:text-ink"><X className="size-5" /></button></div></div>
    <div className="relative min-h-0 flex-1 touch-none cursor-grab select-none overflow-hidden active:cursor-grabbing" onWheel={(event) => { event.preventDefault(); changeZoom(zoom + (event.deltaY < 0 ? .1 : -.1)); }} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { active: true, startX: event.clientX, startY: event.clientY, originX: pan.x, originY: pan.y }; }} onPointerMove={(event) => { const drag = dragRef.current; if (drag.active && zoom > 1) setPan({ x: drag.originX + event.clientX - drag.startX, y: drag.originY + event.clientY - drag.startY }); }} onPointerUp={(event) => { dragRef.current.active = false; event.currentTarget.releasePointerCapture(event.pointerId); }} onPointerCancel={() => { dragRef.current.active = false; }}><img draggable={false} src={active.url} alt={t("{style} {view} preview", { style: styleName, view: t(active.view === "front" ? "Front" : "Side") })} className="pointer-events-none absolute inset-0 size-full object-contain object-center will-change-transform" style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`, transformOrigin: "center" }} /></div>
    <div className="flex h-16 shrink-0 items-center justify-center gap-2 border-t border-white/10 bg-black/20 px-4"><DarkIconButton label={t("Zoom out")} onClick={() => changeZoom(zoom - .25)}><Minus /></DarkIconButton><span className="min-w-16 text-center text-xs font-bold text-white/65">{Math.round(zoom * 100)}%</span><DarkIconButton label={t("Zoom in")} onClick={() => changeZoom(zoom + .25)}><Plus /></DarkIconButton><DarkIconButton label={t("Reset zoom")} onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><RotateCcw /></DarkIconButton></div>
  </div>, document.body)}
  </>;
}

function MakeupSteps({ guide }: { guide?: MakeupGuide }) {
  const { t } = useI18n();
  return <aside className="rounded-[1.6rem] bg-ink p-6 text-ivory shadow-[0_24px_70px_rgba(53,43,35,.14)] sm:p-7">
    <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("MAKEUP STEPS")}</p><h2 className="mt-2 font-display text-3xl">{t("How to do this look")}</h2></div><span className="grid size-10 place-items-center rounded-full bg-white/10"><Sparkles className="size-4" /></span></div>
    {guide ? <>
      <p className="mt-4 text-sm leading-6 text-ivory/65">{guide.summary}</p>
      <ol className="mt-6 space-y-5">{guide.steps.map((step, index) => <li key={step.area} className="flex gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 font-mono text-xs text-ivory/70">{index + 1}</span>
        <div><p className="text-xs font-bold uppercase tracking-wider text-ivory/40">{step.label}</p><p className="mt-1 text-sm leading-6 text-ivory/85">{step.detail}</p>{guide.personalTips?.[step.area] && <p className="mt-2 rounded-lg bg-white/[.07] px-3 py-2 text-xs leading-5 text-ivory/65"><span className="font-bold text-sage">{t("For your features:")}</span>{" "}{guide.personalTips[step.area]}</p>}</div>
      </li>)}</ol>
      <div className="mt-6 rounded-xl bg-white/[.07] p-4 text-xs leading-5 text-ivory/55"><Check className="mr-1 inline size-3.5 text-sage" /> {t("Product types and color families only, no brands. Patch-test new products and compare the preview with your original photo.")}</div>
    </> : <p className="mt-5 text-sm text-ivory/60">{t("Makeup steps are unavailable for this look.")}</p>}
  </aside>;
}

function ViewTab({ active, disabled, onClick, children }: { active: boolean; disabled?: boolean; onClick(): void; children: React.ReactNode }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`rounded-full px-4 py-2 text-xs font-bold transition ${active ? "bg-white text-ink shadow-sm" : "text-ink/45 hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"}`}>{children}</button>;
}

function DarkIconButton({ label, onClick, children }: { label: string; onClick(): void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-10 place-items-center rounded-full border border-white/15 text-white/70 transition hover:bg-white hover:text-ink [&>svg]:size-4">{children}</button>;
}
