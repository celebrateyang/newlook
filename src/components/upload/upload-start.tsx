"use client";

import Image from "next/image";
import { ArrowLeft, Check, ImagePlus } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { makeupLook, SEASON_PALETTES } from "../../../shared/look";

/** Step 1 before a photo is chosen: the upload box and a preview of what the report contains. */
export function UploadStart({ onChoose, onDrop, onRestore, onPrivacy }: { onChoose(): void; onDrop(file?: File): void; onRestore?(): void; onPrivacy(): void }) {
  const { t, locale } = useI18n();
  const sampleColors = SEASON_PALETTES.autumn.slice(0, 4);
  const sampleMakeup = makeupLook("korean-glow");
  return <div id="upload-start" className="grid scroll-mt-20 gap-5 lg:grid-cols-[1fr_1fr]">
    <div className="rounded-[1.6rem] bg-white p-4 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[.15em] text-coral">{t("Step 1")}</p><h2 className="mt-1 text-lg font-bold">{t("Upload one clear selfie")}</h2></div>
        {onRestore && <button onClick={onRestore} type="button" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ink/15 px-3 py-2 text-xs font-bold text-ink/60 transition hover:border-coral hover:text-coral"><ArrowLeft className="size-3.5" /> {" "}{t("Back to saved look")}</button>}
      </div>
      <button type="button" onClick={onChoose} onDrop={(event) => { event.preventDefault(); onDrop(event.dataTransfer.files[0]); }} onDragOver={(event) => event.preventDefault()} className="group flex min-h-72 w-full flex-col items-center justify-center rounded-[1.2rem] border border-dashed border-ink/20 bg-clay/35 px-5 text-center transition hover:border-coral hover:bg-clay/60 lg:min-h-[340px]">
        <span className="mb-5 grid size-16 place-items-center rounded-full bg-coral text-white transition group-hover:scale-105"><ImagePlus className="size-7" /></span><span className="text-lg font-bold">{t("Choose your photo")}</span><span className="mt-2 text-sm text-ink/50">{t("or drop it here")}</span><span className="mt-5 text-xs text-ink/40">{t("JPG, PNG or WebP · Max 10 MB")}</span>
      </button>
      <div className="mt-4 grid gap-2 text-xs text-ink/55"><span className="inline-flex items-center gap-2"><Check className="size-3.5 text-deep-sage" /> {t("Face and hair clearly visible")}</span><span className="inline-flex items-center gap-2"><Check className="size-3.5 text-deep-sage" /> {t("Front-facing, natural light, no filter")}</span></div>
      <p className="mt-4 border-t border-ink/10 pt-3 text-xs leading-5 text-ink/50">{t("Sign in to upload and generate. Photos are processed by OpenAI and stored privately.")} <button type="button" className="font-semibold underline" onClick={onPrivacy}>{t("Photo privacy and deletion")}</button></p>
    </div>

    <div className="rounded-[1.6rem] bg-white p-4 shadow-[0_24px_70px_rgba(53,43,35,.1)] sm:p-5">
      <p className="text-xs font-bold uppercase tracking-[.15em] text-ink/40">{t("What you get")}</p>
      <h2 className="mt-1 text-lg font-bold">{t("Three steps from one selfie")}</h2>
      <ol className="mt-4 grid gap-3">
        <li className="flex items-center gap-4 rounded-2xl bg-clay/35 p-4">
          <StepNumber n={1} />
          <div className="min-w-0 flex-1"><p className="text-sm font-bold">{t("Color season")}</p><p className="mt-0.5 text-xs text-ink/50">{t("Example: Autumn, with the colors that suit you")}</p></div>
          <div className="flex shrink-0 gap-1.5" aria-hidden="true">{sampleColors.map((color) => <span key={color.id} className="size-7 rounded-lg border border-ink/10" style={{ backgroundColor: color.hex }} />)}</div>
        </li>
        <li className="flex items-center gap-4 rounded-2xl bg-clay/35 p-4">
          <StepNumber n={2} />
          <div className="min-w-0 flex-1"><p className="text-sm font-bold">{t("Features and makeup")}</p><p className="mt-0.5 text-xs text-ink/50">{t("Example: almond eyes · {look}", { look: sampleMakeup ? (locale === "zh" ? sampleMakeup.nameZh : sampleMakeup.name) : "" })}</p></div>
        </li>
        <li className="flex items-center gap-4 rounded-2xl bg-clay/35 p-4">
          <StepNumber n={3} />
          <div className="min-w-0 flex-1"><p className="text-sm font-bold">{t("Makeup and hairstyle previews on your photo")}</p><p className="mt-0.5 text-xs text-ink/50">{t("Combine them in one photo and compare with your original")}</p></div>
          <div className="flex shrink-0 gap-1 overflow-hidden rounded-lg">
            <Image src="/images/hairstyles/catalog/french-bob-v1.webp" alt={t("Fictional catalog model before the AI edit")} width={120} height={120} className="size-14 object-cover" />
            <Image src="/images/examples/curtain-bangs-api-example-v1.webp" alt={t("Actual AI curtain-bangs preview on the fictional model")} width={120} height={120} className="size-14 object-cover" />
          </div>
        </li>
      </ol>
      <p className="mt-3 text-xs leading-5 text-ink/40">{t("Examples use fictional models. Your report is based on your own photo.")}</p>
    </div>
  </div>;
}

function StepNumber({ n }: { n: number }) {
  return <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-mono text-xs font-bold text-coral">{n}</span>;
}
