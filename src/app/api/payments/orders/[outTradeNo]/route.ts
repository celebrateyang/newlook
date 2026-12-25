import { NextResponse } from "next/server";
import { ownedConvex } from "@/lib/convex/server";
import { fulfillPaidTransaction, paymentProviders } from "@/lib/payments/fulfill";
import { api } from "../../../../../../convex/_generated/api";
import { OUT_TRADE_NO_PATTERN } from "../../../../../../shared/credits";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ outTradeNo: string }> }) {
  const { outTradeNo } = await params;
  if (!OUT_TRADE_NO_PATTERN.test(outTradeNo)) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const convex = await ownedConvex();
  if (!convex) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  let order = await convex.query(api.payments.orderMine, { outTradeNo });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  // Ask the provider directly in case its notification is late.
  if (order.status === "pending" && new URL(request.url).searchParams.get("sync") === "1" && paymentProviders[order.provider].isConfigured()) {
    try {
      const paid = await paymentProviders[order.provider].queryPaid(order);
      if (paid) {
        await fulfillPaidTransaction(paid);
        order = await convex.query(api.payments.orderMine, { outTradeNo }) ?? order;
      }
    } catch (error) {
      console.error("Payment order query failed", order.provider, error);
    }
  }
  const { checkoutSessionId: omitted, ...visible } = order; void omitted;
  return NextResponse.json(visible, { headers: { "Cache-Control": "private, no-store" } });
}
