import type { PaymentChannel } from "../../../shared/credits";

export interface CheckoutInput { outTradeNo: string; description: string; amount: number; currency: string; expiresAt: number; }
/** Stripe returns a hosted page to redirect to; WeChat Native returns a code to show as a QR code. */
export type CheckoutAction = { kind: "redirect"; url: string } | { kind: "qr"; codeUrl: string };
export interface PaidTransaction { outTradeNo: string; providerTransactionId: string; amount: number; currency: string; paidAt: number; }
export interface PaymentProvider {
  readonly channel: PaymentChannel;
  isConfigured(): boolean;
  createCheckout(input: CheckoutInput): Promise<CheckoutAction>;
  /** Looks up an order with the provider; null while it is unpaid. */
  queryPaid(outTradeNo: string): Promise<PaidTransaction | null>;
}
