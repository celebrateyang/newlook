import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { TestBookings } from "@/components/test-bookings";
import { getLocale } from "@/lib/i18n/server";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function BookingPage({ params }: { params: Promise<{ bookingId: string }> }) { const [locale, { bookingId }] = await Promise.all([getLocale(), params]); const zh = locale === "zh"; return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "服务订单详情" : "Service booking details"}</h1><TestBookings zh={zh} id={bookingId} /></section></main>; }
