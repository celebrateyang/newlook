import "server-only";
import { createHmac } from "node:crypto";
import { publicConvex } from "@/lib/convex/server";
import { api } from "../../../convex/_generated/api";
import { fulfillMessage } from "../../../shared/credits";
import type { CheckoutAction, PaidTransaction, PaymentProvider } from "./types";
import { createCheckoutSession, isStripeConfigured, paidSession, retrieveSession } from "./stripe";
import { createNativeTransaction, isWechatPayConfigured, queryTransaction, successfulTransaction } from "./wechatpay";

/** Hands a provider-verified payment to Convex, signed so the public mutation only trusts this server. */
export async function fulfillPaidTransaction(transaction: PaidTransaction) {
  const secret = process.env.SHARING_SIGNING_SECRET;
  if (!secret || secret.length < 32) throw new Error("SHARING_SIGNING_SECRET is not configured");
  const args = { ...transaction, issuedAt: Date.now() };
  const signature = createHmac("sha256", secret).update(fulfillMessage(args)).digest("hex");
  return publicConvex().mutation(api.payments.fulfill, { ...args, signature });
}

export const wechatPayProvider: PaymentProvider = {
  channel: "wechat",
  isConfigured: isWechatPayConfigured,
  async createCheckout(input): Promise<CheckoutAction> {
    return { kind: "qr", codeUrl: await createNativeTransaction(input) };
  },
  async queryPaid({ outTradeNo }) {
    const result = successfulTransaction(await queryTransaction(outTradeNo));
    if (!result.ok) return null;
    const { ok: omitted, ...paid } = result; void omitted;
    return paid;
  },
};

export const stripeProvider: PaymentProvider = {
  channel: "stripe",
  isConfigured: isStripeConfigured,
  async createCheckout(input): Promise<CheckoutAction> {
    return { kind: "redirect", ...await createCheckoutSession(input) };
  },
  async queryPaid({ outTradeNo, checkoutSessionId }) {
    if (!checkoutSessionId) return null;
    const result = paidSession(await retrieveSession(checkoutSessionId), Date.now());
    if (!result.ok || result.outTradeNo !== outTradeNo) return null;
    const { ok: omitted, ...paid } = result; void omitted;
    return paid;
  },
};

export const paymentProviders: Record<PaymentProvider["channel"], PaymentProvider> = { wechat: wechatPayProvider, stripe: stripeProvider };
