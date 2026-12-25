import { getLocale } from "@/lib/i18n/server";
import Link from "@/components/localized-link";
import { Check } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { CreditPacks } from "@/components/credit-packs";
import { isStripeConfigured } from "@/lib/payments/stripe";
import { DAILY_ANALYSIS_LIMIT, DAILY_FREE_GENERATIONS, OUT_TRADE_NO_PATTERN, WELCOME_CREDITS } from "../../../../shared/credits";

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ order?: string | string[] }> }) {
  // Stripe sends the buyer back with the order number after payment.
  const { order } = await searchParams;
  const returnedOrder = typeof order === "string" && OUT_TRADE_NO_PATTERN.test(order) ? order : undefined;
  const locale = await getLocale();
  const tr = (zh: string, en: string) => locale === "zh" ? zh : en;
  const free = [
    tr(`新账号赠送 ${WELCOME_CREDITS} 次生成，不过期`, `${WELCOME_CREDITS} free generations for every new account, no expiry`),
    tr(`每天再送 ${DAILY_FREE_GENERATIONS} 次，北京时间（UTC+8）零点重置`, `${DAILY_FREE_GENERATIONS} more free generation every day, resetting at midnight Beijing time (UTC+8)`),
    tr(`每天 ${DAILY_ANALYSIS_LIMIT} 次形象分析（色彩季型、五官、妆容和发型建议），不扣生成次数`, `${DAILY_ANALYSIS_LIMIT} look analyses per day (color season, features, makeup and hairstyle advice), without using credits`),
    tr("生成失败自动退回次数", "Credits used by failed generations are returned automatically"),
    tr("化妆步骤、理发师沟通指南、下载、分享和朋友投票免费", "Makeup steps, salon guides, downloads, sharing and friend ratings stay free"),
  ];
  return <main className="min-h-screen bg-ivory"><SiteHeader /><section className="mx-auto max-w-4xl px-5 py-16 sm:px-8 lg:py-24">
    <p className="eyebrow mb-5">{tr("价格", "PRICING")}</p><h1 className="font-display text-5xl leading-none tracking-tight sm:text-6xl">{tr("先免费试，再按次购买。", "Try free, then pay per look.")}</h1>
    <p className="mt-6 text-lg leading-8 text-ink/60">{tr("每张效果图用 1 次：试妆容、试发型、发型 + 妆容合成、参考图换发型和侧面效果。先用每日免费次数，再用赠送次数，最后用购买的次数。没有订阅，不会自动扣费。", "Each preview uses one generation: makeup, hairstyles, hairstyle + makeup combinations, reference transfers and side views. Daily free generations are used first, then welcome credits, then purchased credits. No subscription and no automatic charges.")}</p>
    <article className="mt-10 rounded-3xl border border-ink/10 bg-white p-7"><h2 className="text-sm font-bold">{tr("免费", "Free")}</h2><p className="mt-5 font-display text-5xl">{locale === "zh" ? "¥0" : "$0"}</p>
      <ul className="my-7 space-y-3 text-sm">{free.map(item => <li className="flex items-start gap-2" key={item}><Check className="mt-0.5 size-4 shrink-0 text-coral" />{item}</li>)}</ul>
      <Link href="/" className="button-primary">{tr("免费开始", "Start free")}</Link>
    </article>
    <CreditPacks cardEnabled={isStripeConfigured()} returnedOrder={returnedOrder} />
  </section></main>;
}
