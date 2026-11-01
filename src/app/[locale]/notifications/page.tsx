import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { MarketplaceNotifications } from "@/components/marketplace-notifications";
import { getLocale } from "@/lib/i18n/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function NotificationsPage() {
  const zh = await getLocale() === "zh";
  return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "站内通知" : "Notifications"}</h1><MarketplaceNotifications zh={zh} /></section></main>;
}
