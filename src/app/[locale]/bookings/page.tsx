import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { TestBookings } from "@/components/test-bookings";
import { getLocale } from "@/lib/i18n/server";
import Link from "@/components/localized-link";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function BookingsPage() { const zh = await getLocale() === "zh"; return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "我的服务订单" : "My service bookings"}</h1><Link className="mb-6 inline-block underline" href="/notifications">{zh ? "站内通知" : "Notifications"}</Link><TestBookings zh={zh} /></section></main>; }
