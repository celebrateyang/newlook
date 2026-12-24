"use client";
import { useI18n, useLocalizedFetch } from "@/components/i18n-provider";

import { useLocalizedRouter as useRouter } from "@/components/localized-link";
import { useEffect, useRef, useState } from "react";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import { LookReport, type ReportTab } from "@/components/look-report";
import { photoDirection, makeupLook, type LookDirection, type MakeupLookSlug, type Presentation } from "../../../shared/look";
import { STARTER_HAIRSTYLES, type StarterHairstyleSlug } from "@/lib/hairstyles/catalog";
import type { HomeHistory } from "@/lib/home/history";
import { defaultPreferences, type AdvisorPreferences } from "../../../shared/advisor";
import { savePendingSelfie, takePendingSelfie } from "@/lib/upload/pending-selfie";
import { JourneySteps, journeyState, type JourneyStep } from "./journey-steps";
import { UploadStart } from "./upload-start";
import { ReportHeader } from "./report-header";
import { TryOnSection, type DiscoveryMode, type PendingTryOn, type TryOnKind, type TryOnOptions } from "./try-on-section";
import { addToBoard, boardFrom, boardView, emptyBoard, removeFromBoard, selectOnBoard, type BoardItem } from "@/lib/look/board";

const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 10 * 1024 * 1024;
type Stage = "idle" | "authorizing" | "uploading" | "saving";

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
  const [reportOpen, setReportOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  // Briefly true when the report arrives and the choices change place, so a click meant for the old layout does not use a preview.
  const [settling, setSettling] = useState(false);
  // Changes with every selfie, so answers that arrive for an earlier photo are ignored.
  const photoRef = useRef(0);
  const [stage, setStage] = useState<Stage>("idle");
  const [analysis, setAnalysis] = useState<LookAnalysis | undefined>(initialHistory?.report?.analysis);
  const [analysisPreferences, setAnalysisPreferences] = useState<AdvisorPreferences>(initialHistory?.report?.preferences ?? defaultPreferences);
  const [preferences, setPreferences] = useState<AdvisorPreferences>(initialHistory?.report?.preferences ?? defaultPreferences);
  const [consultationId, setConsultationId] = useState<string | undefined>(initialHistory?.report?.consultationId);
  // Which options suit this photo: the user's own choice, else the quick check after the upload, else the report.
  const [chosenPresentation, setChosenPresentation] = useState<Presentation | undefined>(initialHistory?.direction.chosen);
  const [detected, setDetected] = useState<LookDirection | undefined>(initialHistory?.direction.detected);
  const [checkingDirection, setCheckingDirection] = useState(false);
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
  useEffect(() => {
    if (!settling) return;
    const timer = window.setTimeout(() => setSettling(false), 1000);
    return () => window.clearTimeout(timer);
  }, [settling]);
  function choose(next?: File) {
    restoredSelfieRef.current = false;
    if (!next) return;
    // A file that cannot be used leaves the current selfie and its results alone.
    if (!acceptedTypes.includes(next.type)) return setError(t("Choose a JPG, PNG or WebP image."));
    if (next.size > maxBytes) return setError(t("Your photo must be smaller than 10 MB."));
    photoRef.current += 1;
    setAnalyzing(false); setCheckingDirection(false); setChosenPresentation(undefined); setDetected(undefined); setReportOpen(false); setTryOnKind("makeup");
    setConsultationId(undefined);
    setError(undefined); setTryOnError(undefined); setAnalysis(undefined); setMode("recommend"); setUploadedKey(undefined); setSourceMimeType(undefined); setBoard(emptyBoard); setStage("idle");
    setReportTab(undefined);
    setDimensionsReady(false); autoAnalyzeRef.current = false;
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
    photoRef.current += 1;
    setAnalyzing(false); setCheckingDirection(false); setReportOpen(false);
    setChosenPresentation(initialHistory.direction.chosen); setDetected(initialHistory.direction.detected);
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
    setMode("recommend");
    setError(undefined); setTryOnError(undefined);
    setReportTab(undefined);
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

  /** Uploads the selfie if needed, then prepares the report in the background. Looks can already be tried meanwhile. */
  async function analyze() {
    if (!preview || uploading || analyzing) return;
    const photo = photoRef.current;
    setError(undefined);
    if (!analysis) requestAnimationFrame(() => document.getElementById("look-report")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    try {
      const source = await ensureUploaded();
      if (!source) return;
      setStage("idle");
      setAnalyzing(true);
      if (!analysis && !detected && !chosenPresentation) void checkDirection(source.key, photo);
      const requested = preferences;
      const analyzed = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...source, preferences: requested }) });
      if (!analyzed.ok) throw new Error(await responseError(analyzed, t("Analysis failed")));
      const result = await analyzed.json() as { analysis: LookAnalysis; consultationId: string };
      if (photoRef.current !== photo) return;
      setConsultationId(result.consultationId);
      setAnalysisPreferences(requested);
      setAnalysis(result.analysis); setAnalyzing(false); setSettling(true);
    } catch (cause) {
      if (photoRef.current !== photo) return;
      setStage("idle"); setAnalyzing(false); setError(cause instanceof Error ? cause.message : t("Something went wrong. Please try again."));
    }
  }

  /** A few seconds after the upload: decides whether makeup is offered for this photo. Without an answer the report decides. */
  async function checkDirection(key: string, photo: number) {
    setCheckingDirection(true);
    const answer = await fetch("/api/look/direction", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key }), signal: AbortSignal.timeout(15_000) })
      .then(async (response) => response.ok ? await response.json() as { direction: LookDirection | null } : undefined)
      .catch(() => undefined);
    if (photoRef.current !== photo) return;
    setDetected(answer?.direction ?? undefined);
    setCheckingDirection(false);
  }

  function changePresentation(next: Presentation) {
    setChosenPresentation(next);
    if (next === "feminine") setTryOnKind("makeup");
    if (uploadedKey) void fetch("/api/look/presentation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: uploadedKey, presentation: next }) }).catch(() => undefined);
  }

  function showMode(next: DiscoveryMode, target: string) {
    setTryOnError(undefined); setMode(next);
    requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }

  async function generateReference() {
    if (!uploadedKey || !referenceFile || generationInProgress) return;
    setTryOnError(undefined); setNeedsCredits(false); setReferenceBusy(true);
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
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
      requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (cause) {
      setTryOnError(cause instanceof Error ? cause.message : t("Reference transfer failed. Please try again."));
    } finally {
      setReferenceBusy(false); setReferenceStatus(undefined);
    }
  }

  async function generate(styleSlug: StarterHairstyleSlug) {
    if (!uploadedKey || generationInProgress) return;
    setTryOnError(undefined); setNeedsCredits(false); setGeneratingStyle(styleSlug); setTryOnKind("hair"); if (!analysis) setMode("browse");
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    try {
      const response = await fetch("/api/generations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadKey: uploadedKey, styleSlug, consultationId }) });
      if (!response.ok) throw await previewFailure(response, t("Generation failed"));
      const result = await response.json() as { generationId: string; styleName: string; results: Array<{ url: string }> };
      const first = result.results[0];
      if (!first) throw new Error(t("The image provider returned no result"));
      showOnBoard({ generationId: result.generationId, kind: "hair", url: first.url, name: result.styleName, styleSlug });
      requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (cause) {
      setTryOnError(cause instanceof Error ? cause.message : t("Generation failed. Please try again."));
    } finally {
      setGeneratingStyle(undefined);
    }
  }

  async function generateMakeup(lookSlug: MakeupLookSlug) {
    if (!uploadedKey || generationInProgress) return;
    setTryOnError(undefined); setNeedsCredits(false); setGeneratingMakeup(lookSlug); setTryOnKind("makeup");
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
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
    setTryOnError(undefined); setNeedsCredits(false); setCombining(`${itemName(hair)} + ${itemName(makeup!)}`);
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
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
    requestAnimationFrame(() => document.getElementById("try-on-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  const itemName = (item: Pick<BoardItem, "name" | "nameZh">) => locale === "zh" && item.nameZh ? item.nameZh : t(item.name);

  // Only the upload blocks trying looks; the analysis runs alongside.
  const uploading = stage !== "idle";
  const generationInProgress = Boolean(generatingStyle || generatingMakeup || referenceBusy || combining);
  const workspaceBusy = uploading || generationInProgress;
  const pendingLook = generatingMakeup ? makeupLook(generatingMakeup) : undefined;
  const pending: PendingTryOn | undefined = pendingLook ? { kind: "makeup", name: itemName(pendingLook) }
    : generatingStyle ? { kind: "hair", name: t(STARTER_HAIRSTYLES.find((style) => style.slug === generatingStyle)?.name ?? "hairstyle") }
    : referenceBusy ? { kind: "hair", name: t("reference hairstyle") }
    : combining ? { kind: "combo", name: combining }
    : undefined;
  const direction = photoDirection({ chosen: chosenPresentation, detected, report: analysis?.look.presentation });
  // While the photo is uploading or being checked nothing is offered yet. If the quick check fails, hairstyles are offered
  // until the report answers; if that fails too, the user gets both and decides.
  const options: TryOnOptions = direction ? (direction === "masculine" ? "hair" : "all") : uploading || checkingDirection || (file && !uploadedKey && !error) ? "checking" : analyzing ? "hair" : "all";
  const presentation: Presentation = direction === "masculine" ? "masculine" : "feminine";
  const effectiveTryOnKind: TryOnKind = options === "all" ? tryOnKind : "hair";
  // The report recommends hairstyles for one advice set. When the other one is shown, start from its library instead.
  const reported = analysis?.look.presentation;
  const hairAdviceFits = !reported || reported === "unclear" || !direction || direction === "unclear" || direction === reported;
  const effectiveMode: DiscoveryMode = mode === "recommend" && !(analysis && hairAdviceFits) ? "browse" : mode;
  const preferencesChanged = JSON.stringify(preferences) !== JSON.stringify(analysisPreferences);
  const view = boardView(board);
  const journey = journeyState({ hasPhoto: Boolean(preview), hasResult: Boolean(view.hair || (options === "all" && view.makeup)) });
  const scrollTo = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const goToTryOn = (kind?: TryOnKind) => { if (kind) setTryOnKind(kind); scrollTo("try-on-picker"); };
  function tryMakeupFromReport(lookSlug: MakeupLookSlug) {
    setTryOnKind("makeup");
    void generateMakeup(lookSlug);
  }
  function jump(step: JourneyStep) {
    if (step === 1) return scrollTo(preview ? "look-report" : "upload-start");
    if (step === 2) return goToTryOn();
    scrollTo("try-on-preview");
  }

  return <section aria-label={t("Look advisor")} className="advisor-workspace">
    <input ref={inputRef} aria-label={t("Upload your selfie")} type="file" accept={acceptedTypes.join(",")} className="sr-only" onChange={(event) => choose(event.target.files?.[0])} />
    <input ref={referenceInputRef} aria-label={t("Upload a hairstyle reference photo")} type="file" accept={acceptedTypes.join(",")} className="sr-only" onChange={(event) => chooseReference(event.target.files?.[0])} />
    <JourneySteps {...journey} hairOnly={direction === "masculine"} onJump={jump} />

    {!preview ? <>
      <UploadStart onChoose={() => inputRef.current?.click()} onDrop={choose} onRestore={initialHistory?.sourceUrl ? restoreSavedLook : undefined} onPrivacy={() => router.push("/settings/privacy")} />
      {error && <p role="alert" className="mt-4 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">{t(error)}</p>}
    </> : <>
      <section id="look-report" aria-label={t("Look report")} className="scroll-mt-20 rounded-[1.4rem] bg-white px-4 py-3 shadow-[0_12px_40px_rgba(53,43,35,.07)] sm:px-6">
        <ReportHeader preview={preview} analysis={analysis} presentation={direction ? presentation : undefined} photosVisible={photosVisible} busy={workspaceBusy} uploading={uploading} analyzing={analyzing} failed={Boolean(error)} recommends={options === "all" || hairAdviceFits} open={reportOpen} controls="look-report-detail"
          onToggleOpen={() => setReportOpen((open) => !open)} onAnalyze={() => void analyze()} onTogglePhotos={() => setPhotosVisible((visible) => !visible)} onUploadNew={() => inputRef.current?.click()} onRestore={file && initialHistory?.sourceUrl ? restoreSavedLook : undefined} onPresentationChange={changePresentation} />
        <div id="look-report-detail" hidden={!analysis || !reportOpen} className="border-t border-ink/10 pb-3">
          {analysis && reportOpen && <LookReport analysis={analysis} presentation={presentation} tab={reportTab} onTabChange={setReportTab} onTryOn={() => goToTryOn(presentation === "feminine" ? "makeup" : "hair")} onTryMakeup={tryMakeupFromReport} tryOnBusy={workspaceBusy || !uploadedKey} />}
        </div>
        {error && <p role="alert" className="my-3 rounded-xl bg-butter/55 px-4 py-3 text-sm leading-6 text-ink/70">{t(error)}</p>}
      </section>
      <TryOnSection key={preview}
        analysis={analysis} hairAdviceFits={hairAdviceFits} options={options} presentation={presentation} returning={!file} preview={preview} photosVisible={photosVisible} mode={effectiveMode} busy={uploading || settling} analyzing={analyzing} uploadedKey={uploadedKey}
        preferences={preferences} analysisPreferences={analysisPreferences} preferencesChanged={preferencesChanged}
        board={board} pending={pending} generatingStyle={generatingStyle} generatingMakeup={generatingMakeup} generationInProgress={generationInProgress}
        kind={effectiveTryOnKind} onKindChange={setTryOnKind} onGenerateMakeup={generateMakeup}
        onSelectBoard={(id) => setBoard((current) => selectOnBoard(current, id))} onRemoveFromBoard={(kind) => setBoard((current) => removeFromBoard(current, kind))} onCombine={() => void combine()}
        referencePreview={referencePreview} referenceBusy={referenceBusy} referenceStatus={referenceStatus} copyHairColor={copyHairColor}
        error={tryOnError} needsCredits={needsCredits} quotaRefreshKey={`${generatingStyle ?? ""}:${generatingMakeup ?? ""}:${combining ?? ""}:${referenceBusy}:${uploadedKey ?? ""}`}
        onRecommend={() => showMode("recommend", "recommendations")} onBrowse={() => showMode("browse", "hairstyle-library")} onReference={() => showMode("reference", "reference-transfer")}
        onPreferencesChange={setPreferences} onUpdateReport={() => void analyze()} onGenerate={generate}
        onChooseReference={() => referenceInputRef.current?.click()} onDropReference={chooseReference} onCopyHairColor={setCopyHairColor} onGenerateReference={generateReference}
        onOpenResult={(id) => router.push(`/results/${id}`)} />
    </>}
  </section>;
}
