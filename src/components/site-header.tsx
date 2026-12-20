import { getTranslations } from "@/lib/i18n/server";
import Link from "@/components/localized-link";
import Image from "next/image";
import { UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { ArrowUpRight } from "lucide-react";
import { LanguageSwitcher } from "./language-switcher";
import { ownedConvex } from "@/lib/convex/server";
import { api } from "../../convex/_generated/api";

export async function SiteHeader() {
  const t = await getTranslations();
  const clerkConfigured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const userId = clerkConfigured ? (await auth()).userId : undefined;
  let marketplaceVisible = false, unreadCount = 0;
  if (userId) {
    try {
      const client = await ownedConvex();
      if (client) { const mode = await client.query(api.marketplaceTest.status, {}); marketplaceVisible = mode.productionReady || mode.textOnly; if (marketplaceVisible) unreadCount = await client.query(api.marketplaceNotifications.unreadCount, {}); }
    } catch { /* Fail closed when the marketplace status cannot be read. */ }
  }

  const badge = unreadCount > 0 ? ` (${unreadCount >= 100 ? "99+" : unreadCount})` : "";
  // Signed-in visitors get their own work first; signed-out visitors get what the product is and what it costs.
  // Stylist recruitment is paused, so it has no entry here (the /stylists page itself still works).
  const links: { href: string; label: string; strong?: boolean }[] = userId
    ? [
      { href: "/#try-on", label: t("My try-on board"), strong: true },
      { href: "/looks", label: t("My looks") },
      ...(marketplaceVisible ? [{ href: "/requests", label: t("Hair requests") }, { href: "/bookings", label: t("My bookings") }, { href: "/notifications", label: t("Notifications") + badge }] : []),
      { href: "/pricing", label: t("Pricing") },
      { href: "/settings/privacy", label: t("Photo privacy") },
    ]
    : [
      { href: "/#how-it-works", label: t("How it works") },
      { href: "/pricing", label: t("Pricing") },
      { href: "/#faq", label: t("FAQ") },
    ];

  return <header className="relative z-20 border-b border-ink/10 px-5 sm:px-8 lg:px-12"><div className="mx-auto flex h-14 max-w-7xl items-center justify-between">
    <Link className="flex items-center gap-2 font-display text-xl font-bold tracking-[-.04em]" href="/">
      <Image alt="" aria-hidden="true" className="size-8" height={32} priority src="/brand/newself-mark.png" width={32} />
      <span>newself<span className="text-coral">.</span></span>
    </Link>
    <nav aria-label={t("Main navigation")} className="hidden items-center gap-6 text-xs text-ink/60 md:flex">{links.map(link => <Link key={link.href} className={link.strong ? "font-semibold text-ink hover:text-coral" : "hover:text-ink"} href={link.href}>{link.label}</Link>)}</nav>
    <div className="flex items-center gap-2 sm:gap-3"><LanguageSwitcher />{userId ? <UserButton appearance={{ elements: { avatarBox: "size-8" } }} /> : <Link className="hidden text-xs font-semibold sm:block" href="/sign-in">{t("Sign in")}</Link>}<Link className="inline-flex items-center gap-1.5 rounded-full bg-coral px-3.5 py-2 text-xs font-bold text-white transition hover:bg-ink" href={userId ? "/#look-report" : "/upload"}>{userId ? t("New try-on") : t("Try free")} <ArrowUpRight className="size-3.5" /></Link></div>
  </div><nav aria-label={t("Main navigation")} className="mx-auto flex max-w-7xl flex-wrap gap-x-5 gap-y-2 pb-3 text-xs text-ink/60 md:hidden">{links.map(link => <Link key={link.href} className={link.strong ? "font-semibold text-ink hover:text-coral" : "hover:text-coral"} href={link.href}>{link.label}</Link>)}</nav></header>;
}
