"use client";
import { usePathname } from "next/navigation";
import Link from "@/components/localized-link";
import { useI18n } from "@/components/i18n-provider";

const tabs = [
  { href: "/admin", zh: "总览", en: "Overview" },
  { href: "/admin/users", zh: "用户", en: "Users" },
  { href: "/admin/orders", zh: "订单", en: "Orders" },
  { href: "/admin/generations", zh: "生成质量", en: "Generations" },
] as const;

export function AdminTabs() {
  const { locale } = useI18n();
  const path = usePathname().replace(/^\/(en|zh)(?=\/|$)/, "") || "/";
  const active = (href: string) => href === "/admin" ? path === "/admin" : path.startsWith(href);
  return <nav aria-label={locale === "zh" ? "后台导航" : "Admin navigation"} className="flex gap-1 overflow-x-auto rounded-full bg-clay/50 p-1 text-sm">
    {tabs.map((tab) => <Link key={tab.href} href={tab.href} aria-current={active(tab.href) ? "page" : undefined} className={`whitespace-nowrap rounded-full px-4 py-2 font-semibold ${active(tab.href) ? "bg-white text-ink shadow-sm" : "text-ink/55 hover:text-ink"}`}>{locale === "zh" ? tab.zh : tab.en}</Link>)}
  </nav>;
}
