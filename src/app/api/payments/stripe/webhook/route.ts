import { NextResponse } from "next/server";
import { fulfillPaidTransaction } from "@/lib/payments/fulfill";
import { isStripeConfigured, paidSession, verifyStripeEvent } from "@/lib/payments/stripe";

export const runtime = "nodejs";

/** Stripe retries any answer that is not 2xx. */
export async function POST(request: Request) {
  if (!isStripeConfigured()) return NextResponse.json({ error: "not configured" }, { status: 503 });
  // The signature covers the exact bytes, so read the raw text before parsing.
  const body = await request.text();
  let event;
  try { event = verifyStripeEvent(body, request.headers.get("stripe-signature") ?? ""); }
  catch { return NextResponse.json({ error: "invalid signature" }, { status: 400 }); }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return NextResponse.json({ received: true });
  const result = paidSession(event.data.object, event.created * 1000);
  if (!result.ok) {
    // Delayed payment methods complete the session unpaid and send async_payment_succeeded later.
    if (result.reason !== "incomplete") return NextResponse.json({ received: true });
    console.error("Stripe session is missing its amount", event.id);
    return NextResponse.json({ error: result.reason }, { status: 500 });
  }
  const { ok: omitted, ...paid } = result; void omitted;
  try {
    const outcome = await fulfillPaidTransaction(paid);
    if (!outcome.ok) {
      console.error("Stripe fulfillment failed", outcome.code, paid.outTradeNo);
      // An amount mismatch is recorded on the order for manual review; retrying will not change it.
      if (outcome.code !== "AMOUNT_MISMATCH") return NextResponse.json({ error: outcome.code }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook failed", error);
    return NextResponse.json({ error: "server error" }, { status: 500 });
  }
}
