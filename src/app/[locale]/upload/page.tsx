import { getLocale, getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo/site";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SelfieUploader } from "@/components/upload/selfie-uploader";
import { auth } from "@clerk/nextjs/server";
import Link from "@/components/localized-link";
import { ArrowRight } from "lucide-react";

export async function generateMetadata(): Promise<Metadata> {
  if (await getLocale() === "zh") return pageMetadata("zh", "/zh/upload");
  const t = await getTranslations();
  return { title: t("Upload a selfie"), description: t("Upload one selfie for your color season, facial feature analysis, makeup advice and realistic hairstyle try-ons.") };
}

export default async function UploadPage() {
  const t = await getTranslations();
  // This page always starts with a new selfie; signed-in users can go back to their saved report and previews on the homepage.
  const userId = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (await auth()).userId : undefined;
  return <main className="min-h-screen bg-ivory"><SiteHeader /><div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12 lg:py-10"><div className="mx-auto mb-6 max-w-3xl text-center"><h1 className="font-display text-4xl leading-[1.02] tracking-tight sm:text-5xl"><span className="inline-block">{t("One selfie.")}</span>{" "}<em className="inline-block font-normal text-coral">{t("See your new look.")}</em></h1><p className="mx-auto mt-3 max-w-xl text-base leading-7 text-ink/65">{t("Try makeup or a hairstyle on your own photo. One is enough, or combine both.")}</p>{userId && <Link href="/#try-on" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-coral underline-offset-4 hover:underline">{t("Back to my saved report and previews")} <ArrowRight className="size-4" /></Link>}</div><SelfieUploader /></div></main>;
}
