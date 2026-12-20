"use client";
import { useI18n, useLocalizedFetch } from "@/components/i18n-provider";
import Link from "@/components/localized-link";

import { useEffect, useState } from "react";

type Credits = { remaining: number; daily: { remaining: number; limit: number }; gift: number; paid: number };

export function QuotaNotice({ refreshKey = "", compact = false }: { refreshKey?: string; compact?: boolean }) {
  const fetch = useLocalizedFetch();
  const { locale } = useI18n();
  const tr = (zh: string, en: string) => locale === "zh" ? zh : en;
  const [credits, setCredits] = useState<Credits>();
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return;
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch("/api/generations/quota", { cache: "no-store" });
        if (response.ok) { const next = await response.json(); if (!cancelled) setCredits(next); }
      } catch { /* The server still enforces the balance when the status cannot load. */ }
    }
    void load();
    window.addEventListener("focus", load);
    const timer = window.setInterval(load, 60_000);
    return () => { cancelled = true; window.removeEventListener("focus", load); window.clearInterval(timer); };
  }, [refreshKey, fetch]);
  if (compact) {
    // One line beside the try-on heading: the balance and, when it is empty, where to buy more.
    return <p role="status" className="text-xs leading-5 text-ink/55">
      {credits ? tr(`剩余 ${credits.remaining} 次生成`, `${credits.remaining} generations left`) : tr("每次效果图用 1 次生成，失败自动退回", "Each preview uses 1 generation; failures are refunded")}
      {credits && credits.remaining > 0 && <span className="text-ink/40">{tr(" · 失败自动退回", " · failures are refunded")}</span>}
      {credits?.remaining === 0 && <>{" · "}<Link href="/pricing" className="font-semibold text-coral underline">{tr("购买次数包", "Buy a credit pack")}</Link></>}
    </p>;
  }
  if (!credits) return <p role="status" className="mb-5 rounded-xl bg-clay/50 px-4 py-3 text-xs leading-5 text-ink/60">{tr("新账号赠送 3 次生成，每天再送 1 次。每张效果图（妆容、发型、合成、参考图或侧面）用 1 次，失败自动退回。", "New accounts get 3 free generations plus 1 every day. Each preview (makeup, hairstyle, combination, reference or side view) uses one; failures are refunded.")}</p>;
  const { daily, gift, paid } = credits;
  return <p role="status" className="mb-5 rounded-xl bg-clay/50 px-4 py-3 text-xs leading-5 text-ink/60">
    {tr(`剩余 ${credits.remaining} 次生成`, `${credits.remaining} generations left`)}
    {` (${[tr(`今日免费 ${daily.remaining}/${daily.limit}`, `today's free ${daily.remaining}/${daily.limit}`), gift ? tr(`赠送 ${gift}`, `welcome ${gift}`) : "", paid ? tr(`已购 ${paid}`, `purchased ${paid}`) : ""].filter(Boolean).join(tr("，", ", "))})`}
    {tr("。每日免费次数在北京时间零点重置，生成失败自动退回。", ". The daily free generation resets at midnight Beijing time (UTC+8); failures are refunded.")}{" "}
    {credits.remaining === 0 && <Link href="/pricing" className="font-semibold text-coral underline">{tr("购买次数包", "Buy a credit pack")}</Link>}
  </p>;
}
