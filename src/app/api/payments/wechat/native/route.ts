import { randomBytes } from "node:crypto";
import { ConvexError } from "convex/values";
import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { ownedConvex } from "@/lib/convex/server";
import { sameOrigin } from "@/lib/shares/anonymous";
import { wechatPayProvider } from "@/lib/payments/fulfill";
import { api } from "../../../../../../convex/_generated/api";
import { creditProduct } from "../../../../../../shared/credits";

export const runtime = "nodejs";

const requestSchema = z.object({ productId: z.string().min(1).max(40) });
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

function outTradeNo() {
  return `ns${Array.from(randomBytes(24), byte => ALPHABET[byte % ALPHABET.length]).join("")}`;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  const product = body.success ? creditProduct(body.data.productId) : undefined;
  if (!product || product.channel !== "wechat") return NextResponse.json({ error: "Invalid credit pack" }, { status: 400 });
  if (!wechatPayProvider.isConfigured()) return NextResponse.json({ code: "PAYMENT_UNAVAILABLE", error: "WeChat Pay is not available yet." }, { status: 503 });
  const convex = await ownedConvex();
  if (!convex) return NextResponse.json({ error: "Please sign in before buying credits." }, { status: 401 });
  try {
    const order = await convex.mutation(api.payments.createOrder, { productId: product.id, outTradeNo: outTradeNo(), provider: "wechat" });
    const checkout = await wechatPayProvider.createCheckout({ outTradeNo: order.outTradeNo, description: `newself ${product.nameZh} ${product.credits}次`, amount: order.amount, currency: order.currency, expiresAt: order.expiresAt });
    if (checkout.kind !== "qr") throw new Error("Unexpected WeChat checkout");
    await convex.mutation(api.payments.attachCheckout, { outTradeNo: order.outTradeNo, codeUrl: checkout.codeUrl });
    const qrSvg = await QRCode.toString(checkout.codeUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
    return NextResponse.json({ outTradeNo: order.outTradeNo, amount: order.amount, currency: order.currency, credits: order.credits, expiresAt: order.expiresAt, qrSvg }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ConvexError && typeof error.data === "object" && error.data?.code === "TOO_MANY_ORDERS") return NextResponse.json({ code: "TOO_MANY_ORDERS", error: "Too many unpaid orders. Please try again later." }, { status: 429 });
    console.error("WeChat Pay checkout failed", error);
    return NextResponse.json({ error: "Could not start WeChat Pay. Please try again." }, { status: 502 });
  }
}
