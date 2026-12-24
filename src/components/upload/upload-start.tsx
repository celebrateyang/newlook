"use client";

import Image from "next/image";
import { Fragment, useState } from "react";
import { ArrowLeft, Check, ImagePlus } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import type { Presentation } from "../../../shared/look";

const EXAMPLES: Record<Presentation, Array<{ image: string; label: string }>> = {
  feminine: [
    { image: "/images/examples/feminine-original-v1.webp", label: "Your selfie" },
    { image: "/images/makeup/retro-hong-kong-v1.webp", label: "Makeup only" },
    { image: "/images/hairstyles/catalog/long-bob-v1.webp", label: "Hairstyle only" },
    { image: "/images/examples/combined-long-bob-retro-v1.webp", label: "Both together" },
  ],
  masculine: [
    { image: "/images/hairstyles/catalog/side-part-taper-v1.webp", label: "Your selfie" },
    { image: "/images/hairstyles/catalog/textured-crop-v1.webp", label: "Textured Crop" },
    { image: "/images/hairstyles/catalog/short-quiff-v1.webp", label: "Short Quiff" },
    { image: "/images/hairstyles/catalog/two-block-v1.webp", label: "Two Block" },
  ],
};

/** Step 1 before a photo is chosen: one button, and what the site does shown on a fictional model. */
export function UploadStart({ onChoose, onDrop, onRestore, onPrivacy }: { onChoose(): void; onDrop(file?: File): void; onRestore?(): void; onPrivacy(): void }) {
  const { t } = useI18n();
  const [example, setExample] = useState<Presentation>("feminine");
  const [dragging, setDragging] = useState(false);
  return <div id="upload-start" onDrop={(event) => { event.preventDefault(); setDragging(false); onDrop(event.dataTransfer.files[0]); }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} className={`flex scroll-mt-20 flex-col gap-5 rounded-[1.6rem] bg-white p-5 shadow-[0_24px_70px_rgba(53,43,35,.1)] transition sm:p-7 ${dragging ? "outline-2 outline-dashed outline-coral" : ""}`}>
    <div className="order-2 sm:order-1">
      <div className="mx-auto grid w-fit grid-cols-2 gap-1 rounded-full bg-clay/55 p-1" role="group" aria-label={t("Choose which example to see")}>
        {([["feminine", "Women's example"], ["masculine", "Men's example"]] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setExample(value)} aria-pressed={example === value} className={`min-h-10 rounded-full px-4 text-xs font-bold transition ${example === value ? "bg-white text-ink shadow-sm" : "text-ink/60 hover:text-ink"}`}>{t(label)}</button>)}
      </div>
      <div className="mx-auto mt-4 grid max-w-2xl grid-cols-[1fr_1rem_1fr_1rem_1fr] items-center gap-1 sm:grid-cols-[1fr_1.5rem_1fr_1.5rem_1fr_1.5rem_1.35fr] sm:gap-2">
        {EXAMPLES[example].map(({ image, label }, index) => <Fragment key={image}>
          {index > 0 && <span aria-hidden="true" className={`text-center text-sm text-ink/60 ${index === 3 ? "hidden sm:block" : ""}`}>{index === 1 ? "→" : t("or")}</span>}
          <figure className={index === 3 ? "col-span-5 mx-auto mt-2 w-3/4 sm:col-span-1 sm:mt-0 sm:w-full" : ""}>
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-clay sm:aspect-[4/5]"><Image src={image} alt={t("Example on a fictional model: {style}", { style: t(label) })} fill sizes="(min-width: 640px) 300px, 75vw" className="object-cover" /></div>
            <figcaption className="mt-2 text-center text-xs font-bold sm:text-sm">{t(label)}</figcaption>
          </figure>
        </Fragment>)}
      </div>
      <p className="mt-3 text-center text-xs leading-5 text-ink/60">{example === "feminine" ? t("Examples use a fictional model. The combined image is an illustration.") : t("Examples use a fictional model.")}</p>
    </div>
    <div className="order-1 flex flex-col items-center gap-3 text-center sm:order-2">
      <button type="button" onClick={onChoose} className="button-primary button-main w-full sm:w-auto"><ImagePlus className="size-5" /> {t("Upload a selfie and start")}</button>
      <p className="hidden text-xs text-ink/60 sm:block">{t("or drop it here")} · {t("JPG, PNG or WebP · Max 10 MB")}</p>
      <div className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-ink/65"><span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-deep-sage" /> {t("Face and hair clearly visible")}</span><span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-deep-sage" /> {t("Front-facing, natural light, no filter")}</span></div>
      <p className="max-w-2xl text-xs leading-5 text-ink/60">{t("Sign in to upload and generate. Photos are processed by a third-party AI service and stored privately.")} <button type="button" className="font-semibold underline" onClick={onPrivacy}>{t("Photo privacy and deletion")}</button></p>
      {onRestore && <button onClick={onRestore} type="button" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-coral hover:text-ink"><ArrowLeft className="size-3.5" /> {t("Back to saved look")}</button>}
    </div>
  </div>;
}
