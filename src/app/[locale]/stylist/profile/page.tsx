import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { SiteHeader } from "@/components/site-header";
import { MarketplaceProfileForm } from "@/components/marketplace-profile-form";
import { getLocale } from "@/lib/i18n/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function StylistProfilePage() {
  const zh = await getLocale() === "zh";
  const signedIn = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && Boolean((await auth()).userId);
  return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "理发师接单资料" : "Stylist service profile"}</h1><MarketplaceProfileForm zh={zh} signedIn={signedIn} /></section></main>;
}
