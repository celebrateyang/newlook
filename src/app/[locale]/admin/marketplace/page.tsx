import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { MarketplaceReview } from "@/components/marketplace-review";
import { MarketplaceReports } from "@/components/marketplace-reports";
import { MarketplaceSettings } from "@/components/marketplace-settings";
import { getLocale } from "@/lib/i18n/server";
export const metadata: Metadata = { robots: { index: false, follow: false } };
export default async function MarketplaceAdminPage() {
  const zh = await getLocale() === "zh";
  return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-3xl px-5 py-12"><h1 className="mb-6 text-3xl font-bold">{zh ? "接单资料审核" : "Service profile review"}</h1><MarketplaceReview zh={zh} /><MarketplaceReports zh={zh} /><MarketplaceSettings zh={zh} /></section></main>;
}
