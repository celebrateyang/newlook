import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { SiteHeader } from "@/components/site-header";
import { HairRequests } from "@/components/hair-requests";
import { getLocale } from "@/lib/i18n/server";
import Link from "@/components/localized-link";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function RequestsPage() {
  const zh = await getLocale() === "zh";
  const signedIn = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) && Boolean((await auth()).userId);
  return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "发型需求" : "Hairstyle requests"}</h1>{signedIn && <nav className="mb-6 flex gap-4"><Link className="underline" href="/notifications">{zh ? "站内通知" : "Notifications"}</Link><Link className="underline" href="/bookings">{zh ? "我的订单" : "My bookings"}</Link></nav>}<HairRequests zh={zh} signedIn={signedIn} /></section></main>;
}
