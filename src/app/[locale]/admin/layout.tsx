import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { requireAdminConvex } from "@/lib/admin/server";

export const metadata: Metadata = { title: "newself admin", robots: { index: false, follow: false } };

// Only the admin account (MARKETPLACE_ADMIN_CLERK_IDS) gets past this; everyone else sees a 404.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdminConvex();
  return <main className="min-h-screen bg-ivory text-ink"><SiteHeader /><div className="mx-auto max-w-6xl px-5 py-8 sm:px-8"><AdminTabs /><div className="mt-6">{children}</div></div></main>;
}
