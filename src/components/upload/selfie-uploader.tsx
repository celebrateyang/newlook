"use client";
import { useI18n, useLocalizedFetch } from "@/components/i18n-provider";

import { useLocalizedRouter as useRouter } from "@/components/localized-link";
import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import { LookReport, type ReportTab } from "@/components/look-report";
import { defaultPresentation, makeupLook, type MakeupLookSlug, type Presentation } from "../../../shared/look";
import { STARTER_HAIRSTYLES, type StarterHairstyleSlug } from "@/lib/hairstyles/catalog";
import type { HomeHistory } from "@/lib/home/history";
import { defaultPreferences, type AdvisorPreferences } from "../../../shared/advisor";
import { savePendingSelfie, takePendingSelfie } from "@/lib/upload/pending-selfie";
import { JourneySteps, journeyState, type JourneyStep } from "./journey-steps";
import { UploadStart } from "./upload-start";
import { ReportHeader } from "./report-header";
import { AnalysisProgress } from "./analysis-progress";
import { TryOnSection, type DiscoveryMode, type PendingTryOn, type TryOnKind } from "./try-on-section";
import { addToBoard, boardFrom, boardView, emptyBoard, selectOnBoard, type BoardItem } from "@/lib/look/board";

const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 10 * 1024 * 1024;
type Stage = "idle" | "authorizing" | "uploading" | "saving" | "analyzing" | "complete";

async function responseError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  return `${fallback} (${response.status})`;
}

export function SelfieUploader({ initialHistory }: { initialHistory?: HomeHistory }) {
  const fetch = useLocalizedFetch();
  const { t, locale } = useI18n();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const selectedFileRef = useRef<File | undefined>(undefined);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string | undefined>(initialHistory?.sourceUrl);
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number }>();
  const [error, setError] = useState<string>();
  const [tryOnError, setTryOnError] = useState<string>();
  const [reportTab, setReportTab] = useState<ReportTab>();
  // True once the user moves on to step 3 (or skips the report), so the steps bar shows step 3.
  const [atTryOn, setAtTryOn] = useState(false);
  const [tryOnWithoutReport, setTryOnWithoutReport] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [analysis, setAnalysis] = useState<LookAnalysis | undefined>(initialHistory?.report?.analysis);
  const [analysisPreferences, setAnalysisPreferences] = useState<AdvisorPreferences>(initialHistory?.report?.preferences ?? defaultPreferences);
  const [preferences, setPreferences] = useState<AdvisorPreferences>(initialHistory?.report?.preferences ?? defaultPreferences);
  const [consultationId, setConsultationId] = useState<string | undefined>(initialHistory?.report?.consultationId);
  const [presentation, setPresentation] = useState<Presentation>(initialHistory?.report ? defaultPresentation(initialHistory.report.analysis.look, initialHistory.report.presentation) : "feminine");
  const [mode, setMode] = useState<DiscoveryMode>("recommend");
  const [dimensionsReady, setDimensionsReady] = useState(false);
  const autoAnalyzeRef = useRef(false);
  // Set when the selfie was restored after the sign-in redirect, so a second 401 shows a message instead of looping back to sign-in.
  const restoredSelfieRef = useRef(false);
  const [uploadedKey, setUploadedKey] = useState<string | undefined>(initialHistory?.sourceKey);
  const [sourceMimeType, setSourceMimeType] = useState<(typeof acceptedTypes)[number] | undefined>(initialHistory?.sourceMimeType);
  const [generatingStyle, setGeneratingStyle] = useState<StarterHairstyleSlug>();
  const [generatingMakeup, setGeneratingMakeup] = useState<MakeupLookSlug>();
  const [combining, setCombining] = useState<string>();
  // Set when a preview was refused for lack of credits, so step 3 can link to the credit packs.
  const [needsCredits, setNeedsCredits] = useState(false);
  // Which picker step 3 shows. Returning users start where their latest result was.
  const [tryOnKind, setTryOnKind] = useState<TryOnKind>(initialHistory?.board[0]?.kind === "hair" ? "hair" : "makeup");
  const [referenceFile, setReferenceFile] = useState<File>();
  const [referencePreview, setReferencePreview] = useState<string>();
  const [referenceDimensions, setReferenceDimensions] = useState<{ width: number; height: number }>();
  const [referenceUploadedKey, setReferenceUploadedKey] = useState<string>();
  const [copyHairColor, setCopyHairColor] = useState(false);
  const [referenceBusy, setReferenceBusy] = useState(false);
  const [referenceStatus, setReferenceStatus] = useState<string>();
  const [photosVisible, setPhotosVisible] = useState(true);
  const [board, setBoard] = useState(() => boardFrom(initialHistory?.board ?? []));

  useEffect(() => () => { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (referencePreview?.startsWith("blob:")) URL.revokeObjectURL(referencePreview); }, [referencePreview]);
  useEffect(() => {
    // A newly chosen selfie starts its look report straight away, once its dimensions are known.
    if (!autoAnalyzeRef.current || !file || !dimensionsReady || stage !== "idle" || analysis) return;
    autoAnalyzeRef.current = false;
    void analyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- analyze reads the latest state when this effect fires.
  }, [file, dimensionsReady, stage, analysis]);
  useEffect(() => {
    // A selfie chosen while signed out comes back after sign-in and continues into the report.
    let cancelled = false;
    void takePendingSelfie().then((pending) => {
      if (cancelled || !pending) return;
      choose(pending);
      restoredSelfieRef.current = true;
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on mount.
  }, []);
  function choose(next?: File) {
    restoredSelfieRef.current = false;
    setConsultationId(undefined);
    setError(undefined); setTryOnError(undefined); setAnalysis(undefined); setMode("recommend"); setUploadedKey(undefined); setSourceMimeType(undefined); setBoard(emptyBoard); setStage("idle");
    setReportTab(undefined); setAtTryOn(false); setTryOnWithoutReport(false);
    setDimensionsReady(false); autoAnalyzeRef.current = false;
    if (!next) return;
    if (!acceptedTypes.includes(next.type)) return setError(t("Choose a JPG, PNG or WebP image."));
    if (next.size > maxBytes) return setError(t("Your photo must be smaller than 10 MB."));
    if (preview) URL.revokeObjectURL(preview);
    selectedFileRef.current = next;
    setImageDimensions(undefined);
    setFile(next); setPreview(URL.createObjectURL(next)); setPhotosVisible(true);
    autoAnalyzeRef.current = true;
    void createImageBitmap(next).then((bitmap) => {
      if (selectedFileRef.current === next && bitmap.width > 0 && bitmap.height > 0) {
        setImageDimensions({ width: bitmap.width, height: bitmap.height });
      }
      bitmap.close();
    }).catch(() => undefined).finally(() => { if (selectedFileRef.current === next) setDimensionsReady(true); });
  }

  function restoreSavedLook() {
    setConsultationId(undefined);
    if (!initialHistory) return;
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    selectedFileRef.current = undefined;
    setFile(undefined);
    setPreview(initialHistory.sourceUrl);
    setImageDimensions(initialHistory.sourceWidth && initialHistory.sourceHeight ? { width: initialHistory.sourceWidth, height: initialHistory.sourceHeight } : undefined);
    setUploadedKey(initialHistory.sourceKey);
    setSourceMimeType(initialHistory.sourceMimeType);
    setBoard(boardFrom(initialHistory.board));
    autoAnalyzeRef.current = false;
    setAnalysis(initialHistory.report?.analysis);
    setConsultationId(initialHistory.report?.consultationId);
    setAnalysisPreferences(initialHistory.report?.preferences ?? defaultPreferences);
    setPreferences(initialHistory.report?.preferences ?? defaultPreferences);
    if (initialHistory.report) setPresentation(defaultPresentation(initialHistory.report.analysis.look, initialHistory.report.presentation));
    setMode("recommend");
    setError(undefined); setTryOnError(undefined);
    setReportTab(undefined); setAtTryOn(false); setTryOnWithoutReport(false);
    setStage("idle");
    setPhotosVisible(true);
    if (inputRef.current) inputRef.current.value = "";
  }

  function chooseReference(next?: File) {
    setTryOnError(undefined);
    if (!next) return;
    if (!acceptedTypes.includes(next.type)) return setTryOnError(t("Choose a JPG, PNG or WebP reference image."));
    if (next.size > maxBytes) return setTryOnError(t("Your reference image must be smaller than 10 MB."));
    if (referencePreview?.startsWith("blob:")) URL.revokeObjectURL(referencePreview);
    setReferenceFile(next); setReferencePreview(URL.createObjectURL(next)); setReferenceDimensions(undefined); setReferenceUploadedKey(undefined);
    void createImageBitmap(next).then((bitmap) => {
      if (bitmap.width > 0 && bitmap.height > 0) setReferenceDimensions({ width: bitmap.width, height: bitmap.height });
      bitmap.close();
    }).catch(() => undefined);
  }

  async function ensureUploaded() {
    if (uploadedKey && sourceMimeType) return { key: uploadedKey, mimeType: sourceMimeType };
    if (!file) throw new Error(t("Choose a selfie before continuing."));

    setStage("authorizing");
    const authorization = await fetch("/api/r2/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "original", mimeType: file.type, size: file.size }) });
    if (authorization.status === 401) {
      if (restoredSelfieRef.current) {
        // Still signed out after the redirect: say so once; the next click goes to sign-in again.
        restoredSelfieRef.current = false;
        throw new Error(t("Sign in to analyze your selfie."));
      }
      await savePendingSelfie(file);
      router.push(`/sign-in?redirect_url=${encodeURIComponent(window.location.href)}`);
      return undefined;
    }
    if (!authorization.ok) throw new Error(await responseError(authorization, t("Could not authorize the upload")));
    const upload = await authorization.json() as { uploadUrl: string; key: string };

    setStage("uploading");
    const uploaded = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
    if (!uploaded.ok) throw new Error(`R2 upload failed (${uploaded.status}). Check the bucket CORS policy and token permissions.`);

    setStage("saving");
    const completed = await fetch("/api/uploads/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "original", key: upload.key, mimeType: file.type, size: file.size, ...imageDimensions }) });
    if (!completed.ok) throw new Error(await responseError(completed, t("Could not save the upload")));
    setUploadedKey(upload.key);
    setSourceMimeType(file.type);
    return { key: upload.key, mimeType: file.type };
  }

  async function analyze() {
    if (!preview || busy) return;
    setError(undefined); setMode("recommend");
    setStage("analyzing");
    requestAnimationFrame(() => document.getElementById("look-report")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    try {
      const source = await ensureUploaded();
      if (!source) return;
      setStage("analyzing");
      const requested = preferences;
      const analyzed = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...source, preferences: requested }) });
      if (!analyzed.ok) throw new Error(await responseError(analyzed, t("Analysis failed")));
      const result = await analyzed.json() as { analysis: LookAnalysis; consultationId: string; presentation?: Presentation | null };
      setConsultationId(result.consultationId);
      setAnalysisPreferences(requested);
      setPresentation(defaultPresentation(result.analysis.look, result.presentation ?? undefined));
      setAnalysis(result.analysis); setStage("complete");
      requestAnimationFrame(() => document.getElementById("look-report")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (cause) {
      setStage("idle"); setError(cause instanceof Error ? cause.message : t("Something went wrong. Please try again."));
    }
  }

  function changePresentation(next: Presentation) {
    setPresentation(next);
    void fetch("/api/look/presentation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ presentation: next }) }).catch(() => undefined);
  }

  async function browse() {
    if (!preview || busy) return;
    setTryOnError(undefined); setMode("browse");
    try {
      const source = await ensureUploaded();
      if (!source) return;
      setStage("complete");
      requestAnimationFrame(() => document.getElementById("hairstyle-library")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (cause) {
      setStage("idle"); setMode(analysis ? "recommend" : "browse"); setTryOnError(cause instanceof Error ? cause.message : t("Something went wrong. Please try again."));
    }
  }

  async function reference() {
    if (!preview || busy || referenceBusy) return;
    setTryOnError(undefined); setMode("reference");
    try {
      const source = await ensureUploaded();
      if (!source) return;
      setStage("complete");
      requestAnimationFrame(() => document.getElementById("reference-transfer")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (cause) {
      setStage("idle"); setMode(analysis ? "recommend" : "browse"); setTryOnError(cause instanceof Error ? cause.message : t("Something went wrong. Please try again."));
    }
  }

  async function generateReference() {
    if (!uploadedKey || !referenceFile || generationInProgress) return;
    setTryOnError(undefined); setNeedsCredits(false); setReferenceBusy(true); setAtTryOn(true);
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    try {
      let referenceUploadKey = referenceUploadedKey;
      if (!referenceUploadKey) {
        setReferenceStatus(t("Preparing the reference upload…"));
        const authorization = await fetch("/api/r2/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "reference", mimeType: referenceFile.type, size: referenceFile.size }) });
        if (!authorization.ok) throw new Error(await responseError(authorization, t("Could not authorize the reference upload")));
        const upload = await authorization.json() as { uploadUrl: string; key: string };

        setReferenceStatus(t("Uploading the reference privately…"));
        const uploaded = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": referenceFile.type }, body: referenceFile });
        if (!uploaded.ok) throw new Error(`Reference upload failed (${uploaded.status}). Check the bucket CORS policy.`);

        setReferenceStatus(t("Securing the reference photo…"));
        const completed = await fetch("/api/uploads/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "reference", key: upload.key, mimeType: referenceFile.type, size: referenceFile.size, ...referenceDimensions }) });
        if (!completed.ok) throw new Error(await responseError(completed, t("Could not save the reference upload")));
        referenceUploadKey = upload.key;
        setReferenceUploadedKey(upload.key);
      }

      setReferenceStatus(t("Applying the reference hairstyle…"));
      const response = await fetch("/api/generations/reference", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadKey: uploadedKey, referenceUploadKey, copyHairColor }) });
      if (!response.ok) throw await previewFailure(response, t("Reference transfer failed"));
      const result = await response.json() as { generationId: string; styleName: string; results: Array<{ url: string }> };
      const first = result.results[0];
      if (!first) throw new Error(t("The image provider returned no result"));
      showOnBoard({ generationId: result.generationId, kind: "hair", url: first.url, name: result.styleName });
      requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch (cause) {
      setTryOnError(cause instanceof Error ? cause.message : t("Reference transfer failed. Please try again."));
    } finally {
      setReferenceBusy(false); setReferenceStatus(undefined);
    }
  }

  async function generate(styleSlug: StarterHairstyleSlug) {
    if (!uploadedKey || generationInProgress) return;
    setTryOnError(undefined); setNeedsCredits(false); setGeneratingStyle(styleSlug); setTryOnKind("hair"); setAtTryOn(true);
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    try {
      const response = await fetch("/api/generations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadKey: uploadedKey, styleSlug, consultationId }) });
      if (!response.ok) throw await previewFailure(response, t("Generation failed"));
      const result = await response.json() as { generationId: string; styleName: string; results: Array<{ url: string }> };
      const first = result.results[0];
      if (!first) throw new Error(t("The image provider returned no result"));
      showOnBoard({ generationId: result.generationId, kind: "hair", url: first.url, name: result.styleName, styleSlug });
      requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch (cause) {
      setTryOnError(cause instanceof Error ? cause.message : t("Generation failed. Please try again."));
    } finally {
      setGeneratingStyle(undefined);
    }
  }

  async function generateMakeup(lookSlug: MakeupLookSlug) {
    if (!uploadedKey || generationInProgress) return;
    setTryOnError(undefined); setNeedsCredits(false); setGeneratingMakeup(lookSlug); setTryOnKind("makeup"); setAtTryOn(true);
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    try {
      const response = await fetch("/api/generations/makeup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadKey: uploadedKey, lookSlug, consultationId }) });
      if (!response.ok) throw await previewFailure(response, t("Generation failed"));
      const result = await response.json() as { generationId: string; styleName: string; results: Array<{ url: string }> };
      const first = result.results[0];
      if (!first) throw new Error(t("The image provider returned no result"));
      const look = makeupLook(lookSlug);
      showOnBoard({ generationId: result.generationId, kind: "makeup", url: first.url, name: look?.name ?? result.styleName, nameZh: look?.nameZh, makeupSlug: lookSlug });
    } catch (cause) {
      setTryOnError(cause instanceof Error ? cause.message : t("Generation failed. Please try again."));
    } finally {
      setGeneratingMakeup(undefined);
    }
  }

  /** Applies the makeup look shown on the board on top of the hairstyle shown on the board (one preview, started by the user). */
  async function combine() {
    const { hair, makeup } = boardView(board);
    const look = makeup?.makeupSlug ? makeupLook(makeup.makeupSlug) : undefined;
    if (!hair || !look || generationInProgress) return;
    const hairZh = hair.nameZh ?? (locale === "zh" ? t(hair.name) : undefined);
    setTryOnError(undefined); setNeedsCredits(false); setCombining(`${itemName(hair)} + ${itemName(makeup!)}`); setAtTryOn(true);
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    try {
      const response = await fetch("/api/generations/combo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hairGenerationId: hair.generationId, lookSlug: look.slug, consultationId }) });
      if (!response.ok) throw await previewFailure(response, t("Generation failed"));
      const result = await response.json() as { generationId: string; results: Array<{ url: string }> };
      const first = result.results[0];
      if (!first) throw new Error(t("The image provider returned no result"));
      showOnBoard({
        generationId: result.generationId, kind: "combo", url: first.url,
        name: `${hair.name} + ${look.name}`, nameZh: hairZh ? `${hairZh} + ${look.nameZh}` : undefined,
        styleSlug: hair.styleSlug, makeupSlug: look.slug, baseGenerationId: hair.generationId,
      });
    } catch (cause) {
      setTryOnError(cause instanceof Error ? cause.message : t("Generation failed. Please try again."));
    } finally {
      setCombining(undefined);
    }
  }

  async function previewFailure(response: Response, fallback: string) {
    if (response.status === 402) setNeedsCredits(true);
    return new Error(await responseError(response, fallback));
  }

  function showOnBoard(item: BoardItem) {
    setBoard((current) => addToBoard(current, item));
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }
  const itemName = (item: Pick<BoardItem, "name" | "nameZh">) => locale === "zh" && item.nameZh ? item.nameZh : t(item.name);

  const busy = stage !== "idle" && stage !== "complete";
  const uploading = stage === "authorizing" || stage === "uploading" || stage === "saving";
  const generationInProgress = Boolean(generatingStyle || generatingMakeup || referenceBusy || combining);
  const workspaceBusy = busy || generationInProgress;
  const pendingLook = generatingMakeup ? makeupLook(generatingMakeup) : undefined;
  const pending: PendingTryOn | undefined = pendingLook ? { kind: "makeup", name: itemName(pendingLook) }
    : generatingStyle ? { kind: "hair", name: t(STARTER_HAIRSTYLES.find((style) => style.slug === generatingStyle)?.name ?? "hairstyle") }
    : referenceBusy ? { kind: "hair", name: t("reference hairstyle") }
    : combining ? { kind: "combo", name: combining }
    : undefined;
  const effectiveTryOnKind: TryOnKind = presentation === "masculine" ? "hair" : tryOnKind;
  const preferencesChanged = JSON.stringify(preferences) !== JSON.stringify(analysisPreferences);
  const tryOnOpen = Boolean(analysis) || (tryOnWithoutReport && Boolean(uploadedKey));
  useEffect(() => {
    // The steps bar follows the scroll position: step 3 is current once the try-on section reaches the upper part of the screen.
    const target = tryOnOpen ? document.getElementById("try-on") : null;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setAtTryOn(entry.isIntersecting || entry.boundingClientRect.top < 0);
    }, { rootMargin: "0px 0px -55% 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [tryOnOpen]);
  const journey = journeyState({ hasPhoto: Boolean(preview), hasReport: Boolean(analysis), tryOnOpen, hasResult: board.items.length > 0, atTryOn });
  const scrollTo = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const goToTryOn = (kind?: TryOnKind) => { if (kind) setTryOnKind(kind); setAtTryOn(true); scrollTo("try-on"); };
  function tryMakeupFromReport(lookSlug: MakeupLookSlug) {
    goToTryOn("makeup");
    void generateMakeup(lookSlug);
  }
  function jump(step: JourneyStep) {
    if (step === 3) return goToTryOn();
    setAtTryOn(false);
    scrollTo(preview ? "look-report" : "upload-start");
  }
  function skipToTryOn() {
    setTryOnWithoutReport(true); setAtTryOn(true);
    void browse();
  }

  return <section aria-label={t("Look advisor")} className="advisor-workspace">
    <input ref={inputRef} aria-label={t("Upload your selfie")} type="file" accept={acceptedTypes.join(",")} className="sr-only" onChange={(event) => choose(event.target.files?.[0])} />
    <input ref={referenceInputRef} aria-label={t("Upload a hairstyle reference photo")} type="file" accept={acceptedTypes.join(",")} className="sr-only" onChange={(event) => chooseReference(event.target.files?.[0])} />
    <JourneySteps {...journey} onJump={jump} />

    {!preview ? <>
      <UploadStart onChoose={() => inputRef.current?.click()} onDrop={choose} onRestore={initialHistory?.sourceUrl ? restoreSavedLook : undefined} onPrivacy={() => router.push("/settings/privacy")} />
      {error && <p role="alert" className="mt-4 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">{t(error)}</p>}
    </> : <>
      <section id="look-report" aria-label={t("Look report")} className="scroll-mt-20 rounded-[1.6rem] bg-white p-5 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-7">
        <ReportHeader preview={preview} analysis={analysis} presentation={presentation} photosVisible={photosVisible} busy={workspaceBusy} onTogglePhotos={() => setPhotosVisible((visible) => !visible)} onUploadNew={() => inputRef.current?.click()} onRestore={file && initialHistory?.sourceUrl ? restoreSavedLook : undefined} onPresentationChange={changePresentation} />
        {analysis
          ? <LookReport analysis={analysis} presentation={presentation} tab={reportTab} onTabChange={(next) => { setReportTab(next); setAtTryOn(false); }} onTryOn={() => goToTryOn(presentation === "feminine" ? "makeup" : "hair")} onTryMakeup={tryMakeupFromReport} tryOnBusy={generationInProgress || !uploadedKey} />
          : busy ? <AnalysisProgress uploading={uploading} />
          : <StartReport onStart={analyze} onSkip={skipToTryOn} failed={Boolean(error)} />}
        {error && <p role="alert" className="mt-4 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">{t(error)}</p>}
      </section>
      {tryOnOpen && <TryOnSection
        analysis={analysis} presentation={presentation} preview={preview} photosVisible={photosVisible} mode={mode} busy={busy} uploadedKey={uploadedKey}
        preferences={preferences} analysisPreferences={analysisPreferences} preferencesChanged={preferencesChanged}
        board={board} pending={pending} generatingStyle={generatingStyle} generatingMakeup={generatingMakeup} generationInProgress={generationInProgress}
        kind={effectiveTryOnKind} onKindChange={setTryOnKind} onGenerateMakeup={generateMakeup}
        onSelectBoard={(id) => setBoard((current) => selectOnBoard(current, id))} onCombine={() => void combine()}
        referencePreview={referencePreview} referenceBusy={referenceBusy} referenceStatus={referenceStatus} copyHairColor={copyHairColor}
        error={tryOnError} needsCredits={needsCredits} quotaRefreshKey={`${generatingStyle ?? ""}:${generatingMakeup ?? ""}:${combining ?? ""}:${referenceBusy}:${uploadedKey ?? ""}`}
        onRecommend={() => setMode("recommend")} onBrowse={browse} onReference={reference}
        onPreferencesChange={setPreferences} onUpdateReport={analyze} onGenerate={generate}
        onChooseReference={() => referenceInputRef.current?.click()} onDropReference={chooseReference} onCopyHairColor={setCopyHairColor} onGenerateReference={generateReference}
        onOpenResult={(id) => router.push(`/results/${id}`)} />}
    </>}
  </section>;
}

function StartReport({ onStart, onSkip, failed }: { onStart(): void; onSkip(): void; failed: boolean }) {
  const { t } = useI18n();
  return <div className="mt-6 rounded-2xl bg-clay/35 p-5 text-center sm:p-7">
    <p className="mx-auto max-w-lg text-sm leading-6 text-ink/60">{t("Color season, facial features, makeup and hairstyle advice from this selfie.")}</p>
    <button type="button" onClick={onStart} className="button-primary mt-4"><Sparkles className="size-4" /> {failed ? t("Try the analysis again") : t("Analyze my selfie")}</button>
    <p className="mt-3 text-xs text-ink/40">{t("Analysis included · About one minute")}</p>
    <button type="button" onClick={onSkip} className="mt-4 text-xs font-bold text-ink/50 underline-offset-2 hover:text-coral hover:underline">{t("Skip the report and browse hairstyles")}</button>
  </div>;
}
