"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { useI18n, useLocalizedFetch } from "@/components/i18n-provider";
import Link, { useLocalizedRouter } from "@/components/localized-link";
import { CREDIT_PRODUCTS, formatPrice, type CreditProduct, type PaymentChannel } from "../../shared/credits";

type Checkout = { outTradeNo: string; qrSvg: string; credits: number; amount: number; currency: "CNY" | "USD"; expiresAt: number };
type Phase = { kind: "idle" } | { kind: "starting"; productId: string } | { kind: "paying"; checkout: Checkout } | { kind: "confirming"; outTradeNo: string } | { kind: "paid"; credits: number; balance?: number } | { kind: "error"; message: string; signIn?: boolean };

const REDIRECT_SECONDS = 5;
/** How long to wait for a card payment to be confirmed after the buyer returns from Stripe. */
const CONFIRM_TIMEOUT_MS = 90_000;

export function CreditPacks({ cardEnabled, returnedOrder }: { cardEnabled: boolean; returnedOrder?: string }) {
  const { locale } = useI18n();
  const fetch = useLocalizedFetch();
  const tr = useCallback((zh: string, en: string) => locale === "zh" ? zh : en, [locale]);
  const [phase, setPhase] = useState<Phase>(returnedOrder ? { kind: "confirming", outTradeNo: returnedOrder } : { kind: "idle" });
  const [channel, setChannel] = useState<PaymentChannel>(cardEnabled && locale !== "zh" ? "stripe" : "wechat");
  const dialogRef = useRef<HTMLDivElement>(null);
  const router = useLocalizedRouter();
  // After payment the buyer goes back to the homepage try-on board automatically, so they can keep trying looks and combinations.
  const [secondsLeft, setSecondsLeft] = useState(REDIRECT_SECONDS);

  async function buy(product: CreditProduct) {
    setPhase({ kind: "starting", productId: product.id });
    const card = product.channel === "stripe";
    try {
      const response = await fetch(card ? "/api/payments/stripe/checkout" : "/api/payments/wechat/native", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: product.id }) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) return setPhase({ kind: "error", message: tr("请先登录再购买。", "Please sign in before buying credits."), signIn: true });
      if (response.status === 503) return setPhase({ kind: "error", message: card ? tr("银行卡支付即将开放，请稍后再来。", "Card payment is not available yet. Please check back soon.") : tr("微信支付即将开放，请稍后再来。", "WeChat Pay is not available yet. Please check back soon.") });
      if (response.status === 429) return setPhase({ kind: "error", message: tr("未支付的订单太多，请稍后再试。", "Too many unpaid orders. Please try again later.") });
      if (card) {
        if (!response.ok || !data.url) return setPhase({ kind: "error", message: tr("无法发起银行卡支付，请重试。", "Could not start card payment. Please try again.") });
        window.location.assign(data.url);
        return;
      }
      if (!response.ok || !data.qrSvg) return setPhase({ kind: "error", message: tr("无法发起微信支付，请重试。", "Could not start WeChat Pay. Please try again.") });
      setPhase({ kind: "paying", checkout: data as Checkout });
    } catch {
      setPhase({ kind: "error", message: tr("网络错误，请重试。", "Network error. Please try again.") });
    }
  }

  useEffect(() => {
    // Drop the order number from the address so a refresh does not repeat the confirmation.
    if (returnedOrder) window.history.replaceState(null, "", window.location.pathname);
    // Coming back from Stripe with the browser's back button can restore this page mid-redirect.
    const restore = (event: PageTransitionEvent) => { if (event.persisted) setPhase({ kind: "idle" }); };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [returnedOrder]);

  const checkout = phase.kind === "paying" ? phase.checkout : null;
  const confirming = phase.kind === "confirming";
  const waitingFor = phase.kind === "confirming" ? phase.outTradeNo : checkout?.outTradeNo;
  const expiresAt = checkout?.expiresAt;
  useEffect(() => {
    if (!waitingFor) return;
    const deadline = expiresAt ?? Date.now() + CONFIRM_TIMEOUT_MS;
    let cancelled = false, polls = 0;
    const timer = window.setInterval(async () => {
      if (Date.now() > deadline) { window.clearInterval(timer); if (!cancelled) setPhase({ kind: "error", message: confirming ? tr("暂时还没确认到这笔付款。如果你已付款，次数会自动到账；几分钟后仍未到账，请联系 hello@newself.cc。", "We could not confirm this payment yet. If you paid, your credits will be added automatically. If they are not there in a few minutes, email hello@newself.cc.") : tr("订单已过期，请重新购买。", "This order expired. Please start again.") }); return; }
      polls += 1;
      try {
        // Ask the payment provider directly every other poll in case its notification is late.
        const response = await fetch(`/api/payments/orders/${waitingFor}${confirming || polls % 2 === 0 ? "?sync=1" : ""}`, { cache: "no-store" });
        const order = response.ok ? await response.json() : null;
        if (!cancelled && order?.status === "paid") {
          window.clearInterval(timer);
          setSecondsLeft(REDIRECT_SECONDS);
          setPhase({ kind: "paid", credits: order.credits });
          // Show the new total so the buyer can see the credits arrived.
          const quota = await fetch("/api/generations/quota", { cache: "no-store" }).then((res) => res.ok ? res.json() as Promise<{ remaining: number }> : null).catch(() => null);
          if (!cancelled && quota) setPhase({ kind: "paid", credits: order.credits, balance: quota.remaining });
        }
      } catch { /* Keep polling; the notification still grants the credits. */ }
    }, 3000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [waitingFor, expiresAt, confirming, fetch, tr]);

  useEffect(() => { if (phase.kind === "paying" || phase.kind === "confirming" || phase.kind === "paid") dialogRef.current?.focus(); }, [phase.kind]);
  const paid = phase.kind === "paid";
  useEffect(() => {
    if (!paid) return;
    const timer = window.setInterval(() => setSecondsLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [paid]);
  useEffect(() => { if (paid && secondsLeft === 0) router.push("/#try-on"); }, [paid, secondsLeft, router]);

  const close = () => setPhase({ kind: "idle" });
  return <section aria-labelledby="credit-packs-title" className="mt-10">
    <h2 id="credit-packs-title" className="text-sm font-bold">{tr("次数包", "Credit packs")}</h2>
    <p className="mt-2 text-sm leading-6 text-ink/60">{tr("1 次 = 1 张效果图：试妆容、试发型、发型 + 妆容合成、参考图换发型或侧面效果。形象分析不扣次数。购买的次数 365 天内有效，生成失败自动退回。", "1 credit = 1 preview: a makeup look, a hairstyle, a hairstyle + makeup combination, a reference transfer or a side view. Look analyses don't use credits. Purchased credits last 365 days; credits used by failed generations are returned automatically.")}</p>
    {cardEnabled && <div role="group" aria-label={tr("支付方式", "Payment method")} className="mt-5 inline-flex rounded-full border border-ink/10 bg-white p-1">
      {(locale === "zh" ? ["wechat", "stripe"] as const : ["stripe", "wechat"] as const).map(option => <button key={option} type="button" aria-pressed={channel === option} disabled={phase.kind === "starting"} onClick={() => { setChannel(option); setPhase({ kind: "idle" }); }} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${channel === option ? "bg-ink text-white" : "text-ink/60 hover:text-ink"}`}>
        {option === "stripe" ? tr("银行卡（美元）", "Card (USD)") : tr("微信支付（人民币）", "WeChat Pay (CNY)")}
      </button>)}
    </div>}
    <ul className="mt-5 grid gap-4 sm:grid-cols-3">{CREDIT_PRODUCTS.filter(product => product.channel === channel).map(product => <li key={product.id} className={`flex flex-col rounded-3xl border bg-white p-6 ${product.featured ? "border-coral" : "border-ink/10"}`}>
      {product.featured && <span className="mb-3 self-start rounded-full bg-coral/10 px-3 py-1 text-xs font-bold text-coral">{tr("最受欢迎", "Most popular")}</span>}
      <h3 className="text-sm font-bold">{locale === "zh" ? product.nameZh : product.nameEn}</h3>
      <p className="mt-3 font-display text-4xl">{formatPrice(product)}</p>
      <p className="mt-2 text-sm text-ink/60">{tr(`${product.credits} 次生成`, `${product.credits} generations`)} · {tr(`约 ${formatPrice({ amount: Math.round(product.amount / product.credits), currency: product.currency })}/次`, `about ${formatPrice({ amount: Math.round(product.amount / product.credits), currency: product.currency })} each`)}</p>
      <div className="mt-auto pt-6"><button type="button" className="button-primary w-full" disabled={phase.kind === "starting"} onClick={() => void buy(product)}>
        {phase.kind === "starting" && phase.productId === product.id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}{product.channel === "stripe" ? tr("银行卡支付", "Pay by card") : tr("微信支付", "Pay with WeChat")}
      </button></div>
    </li>)}</ul>
    <p className="mt-4 text-xs leading-5 text-ink/50">{channel === "stripe" && tr("银行卡付款在 Stripe 的安全页面完成，我们不会接触你的卡号。部分地区可在付款页选择当地货币，汇率由 Stripe 提供，已含换汇费。", "Card payments are completed on Stripe's secure page; we never see your card number. In many countries you can choose your local currency there, at an exchange rate from Stripe that includes a conversion fee. ")}{tr("次数包售出后不予退款，法律另有规定的除外。付款或到账问题请联系 hello@newself.cc。", "Credit packs are non-refundable, except where the law requires otherwise. For payment problems or missing credits, email hello@newself.cc.")} <Link href="/terms" className="underline">{tr("服务条款", "Terms")}</Link></p>
    {phase.kind === "error" && <p role="alert" className="mt-4 rounded-xl bg-butter/50 px-4 py-3 text-sm">{phase.message} {phase.signIn && <Link href={`/sign-in?redirect_url=${encodeURIComponent(typeof window === "undefined" ? "/pricing" : window.location.href)}`} className="font-semibold underline">{tr("登录", "Sign in")}</Link>}</p>}
    {(phase.kind === "paying" || phase.kind === "confirming" || phase.kind === "paid") && <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-5" onKeyDown={event => { if (event.key === "Escape") close(); }}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title" className="relative w-full max-w-sm rounded-3xl bg-white p-7 text-center outline-none">
        <button type="button" onClick={close} className="absolute right-4 top-4 rounded-full p-1 text-ink/50 hover:text-ink" aria-label={tr("关闭", "Close")}><X className="size-5" /></button>
        {phase.kind === "paying" ? <>
          <h3 id="payment-dialog-title" className="text-lg font-bold">{tr("微信扫码支付", "Scan with WeChat")}</h3>
          <p className="mt-2 text-sm text-ink/60">{formatPrice(phase.checkout)} · {tr(`${phase.checkout.credits} 次`, `${phase.checkout.credits} credits`)}</p>
          <div className="mx-auto mt-5 w-56" role="img" aria-label={tr("微信支付二维码", "WeChat Pay QR code")} dangerouslySetInnerHTML={{ __html: phase.checkout.qrSvg }} />
          <p className="mt-4 text-xs leading-5 text-ink/55">{tr("请用微信“扫一扫”扫描二维码。在手机上可以截图后用另一台设备扫描。支付完成后这里会自动更新。", "Open WeChat and use Scan. On a phone, you can screenshot this code and scan it from another device. This window updates automatically after payment.")}</p>
          <p role="status" className="mt-3 flex items-center justify-center gap-2 text-xs text-ink/50"><Loader2 className="size-3 animate-spin" aria-hidden />{tr("等待支付…", "Waiting for payment…")}</p>
        </> : phase.kind === "confirming" ? <>
          <Loader2 className="mx-auto size-10 animate-spin text-coral" aria-hidden />
          <h3 id="payment-dialog-title" className="mt-3 text-lg font-bold">{tr("正在确认付款", "Confirming your payment")}</h3>
          <p role="status" className="mt-2 text-sm leading-6 text-ink/60">{tr("通常只需几秒，请不要重复付款。", "This usually takes a few seconds. Please don't pay again.")}</p>
        </> : <>
          <Check className="mx-auto size-10 text-coral" aria-hidden />
          <h3 id="payment-dialog-title" className="mt-3 text-lg font-bold">{tr("支付成功", "Payment complete")}</h3>
          <p role="status" className="mt-2 text-sm leading-6 text-ink/60">
            {tr(`已到账 ${phase.credits} 次。`, `${phase.credits} credits added.`)}
            {phase.balance !== undefined && tr(`现在共有 ${phase.balance} 次可用。`, ` You now have ${phase.balance} to use.`)}
          </p>
          <p className="mt-1 text-xs leading-5 text-ink/45">{tr("试妆容、试发型、合成发型 + 妆容都可以用。你的自拍和效果图都还在。", "Use them for makeup, hairstyles and hairstyle + makeup combinations. Your selfie and previews are still there.")}</p>
          <Link href="/#try-on" className="button-primary mt-6 inline-flex">{tr("回到首页继续试", "Back to my looks now")}</Link>
          <p className="mt-2 text-xs text-ink/45" aria-live="polite">{tr(`${secondsLeft} 秒后自动回到首页，在照片上继续试效果和合成搭配`, `Returning to your try-on board in ${secondsLeft} s`)}</p>
          <Link href="/looks" className="mt-3 block text-xs font-semibold text-ink/50 underline-offset-2 hover:text-coral hover:underline">{tr("查看我的作品", "See my saved looks")}</Link>
        </>}
      </div>
    </div>}
  </section>;
}
