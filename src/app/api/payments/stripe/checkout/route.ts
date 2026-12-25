import { ConvexError } from "convex/values";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ownedConvex } from "@/lib/convex/server";
import { localizedPath } from "@/lib/i18n/locale";
import { getLocale } from "@/lib/i18n/server";
import { stripeProvider } from "@/lib/payments/fulfill";
import { newOutTradeNo } from "@/lib/payments/order-number";
import { sameOrigin } from "@/lib/shares/anonymous";
import { api } from "../../../../../../convex/_generated/api";
import { creditProduct } from "../../../../../../shared/credits";

export const runtime = "nodejs";

const requestSchema = z.object({ productId: z.string().min(1).max(40) });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  const product = body.success ? creditProduct(body.data.productId) : undefined;
  if (!product || product.channel !== "stripe") return NextResponse.json({ error: "Invalid credit pack" }, { status: 400 });
  if (!stripeProvider.isConfigured()) return NextResponse.json({ code: "PAYMENT_UNAVAILABLE", error: "Card payment is not available yet." }, { status: 503 });
  try {
    const convex = await ownedConvex();
    if (!convex) return NextResponse.json({ error: "Please sign in before buying credits." }, { status: 401 });
    const locale = await getLocale();
    const order = await convex.mutation(api.payments.createOrder, { productId: product.id, outTradeNo: newOutTradeNo(), provider: "stripe" });
    const checkout = await stripeProvider.createCheckout({
      outTradeNo: order.outTradeNo, amount: order.amount, currency: order.currency, expiresAt: order.expiresAt, locale,
      description: locale === "zh" ? `newself ${product.nameZh} ${order.credits} 次` : `newself ${product.nameEn}: ${order.credits} credits`,
      returnUrl: new URL(localizedPath("/pricing", locale), request.url).toString(),
    });
    if (checkout.kind !== "redirect") throw new Error("Unexpected Stripe checkout");
    await convex.mutation(api.payments.attachStripeSession, { outTradeNo: order.outTradeNo, sessionId: checkout.sessionId });
    return NextResponse.json({ url: checkout.url }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ConvexError && typeof error.data === "object" && error.data?.code === "TOO_MANY_ORDERS") return NextResponse.json({ code: "TOO_MANY_ORDERS", error: "Too many unpaid orders. Please try again later." }, { status: 429 });
    console.error("Stripe checkout failed", error);
    return NextResponse.json({ error: "Could not start card payment. Please try again." }, { status: 502 });
  }
}
