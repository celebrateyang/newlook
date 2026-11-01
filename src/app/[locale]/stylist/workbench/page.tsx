import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { SiteHeader } from "@/components/site-header";
import { StylistWorkbench } from "@/components/stylist-workbench";
import { getLocale } from "@/lib/i18n/server";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function WorkbenchPage() {
  const zh = await getLocale() === "zh", signedIn = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && Boolean((await auth()).userId);
  return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "理发师工作台" : "Stylist workbench"}</h1><StylistWorkbench zh={zh} signedIn={signedIn} /></section></main>;
}
