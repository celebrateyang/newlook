import "server-only";
import Stripe from "stripe";
import { OUT_TRADE_NO_PATTERN } from "../../../shared/credits";
import type { CheckoutInput, PaidTransaction } from "./types";

let client: { key: string; stripe: Stripe } | undefined;
function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured");
  if (client?.key !== key) client = { key, stripe: new Stripe(key, { maxNetworkRetries: 2, timeout: 20_000 }) };
  return client.stripe;
}

/** Card payment stays hidden until the webhook can be verified too. */
export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}

export async function createCheckoutSession(input: CheckoutInput) {
  if (!input.returnUrl) throw new Error("Stripe Checkout needs a return URL");
  const success = new URL(input.returnUrl);
  success.searchParams.set("order", input.outTradeNo);
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    client_reference_id: input.outTradeNo,
    line_items: [{ quantity: 1, price_data: { currency: input.currency.toLowerCase(), unit_amount: input.amount, product_data: { name: input.description } } }],
    // Buyers may pay in their local currency. amount_total and currency on the session stay in USD
    // (presentment_details holds the local amount), so the order check still compares the listed price.
    adaptive_pricing: { enabled: true },
    metadata: { app: "newself", outTradeNo: input.outTradeNo },
    payment_intent_data: { metadata: { app: "newself", outTradeNo: input.outTradeNo } },
    locale: input.locale ?? "auto",
    expires_at: Math.floor(input.expiresAt / 1000),
    success_url: success.toString(),
    cancel_url: input.returnUrl,
  }, { idempotencyKey: input.outTradeNo });
  if (!session.url) throw new Error("Stripe returned no Checkout URL");
  return { url: session.url, sessionId: session.id };
}

export type SessionResult = ({ ok: true } & PaidTransaction) | { ok: false; reason: "not_newself" | "not_paid" | "incomplete" };

/** Reads a verified Checkout Session. The Stripe account may also sell other products, which are ignored. */
export function paidSession(session: Stripe.Checkout.Session, paidAt: number): SessionResult {
  const outTradeNo = session.client_reference_id;
  if (session.metadata?.app !== "newself" || !outTradeNo || !OUT_TRADE_NO_PATTERN.test(outTradeNo)) return { ok: false, reason: "not_newself" };
  if (session.payment_status !== "paid") return { ok: false, reason: "not_paid" };
  if (session.amount_total === null || !session.currency) return { ok: false, reason: "incomplete" };
  const intent = session.payment_intent;
  return { ok: true, outTradeNo, providerTransactionId: (typeof intent === "string" ? intent : intent?.id) ?? session.id, amount: session.amount_total, currency: session.currency.toUpperCase(), paidAt };
}

export async function retrieveSession(sessionId: string) {
  return stripe().checkout.sessions.retrieve(sessionId);
}

/** Throws when the signature does not match the raw request body. */
export function verifyStripeEvent(body: string, signature: string) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET is not configured");
  return stripe().webhooks.constructEvent(body, signature, secret);
}
