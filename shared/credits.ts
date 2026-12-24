// Free allowance and credit pack definitions. Prices live only here on the server side;
// checkout requests carry a product ID and never an amount.
export const WELCOME_CREDITS = 3;
export const DAILY_FREE_GENERATIONS = 1;
export const DAILY_ANALYSIS_LIMIT = 3;
export const PAID_CREDIT_VALIDITY_MS = 365 * 86_400_000;
export const PAYMENT_ORDER_TTL_MS = 2 * 3_600_000;
export const MAX_PENDING_ORDERS_PER_HOUR = 10;
/** Most credits an admin can give an account in one go. */
export const MAX_MANUAL_GRANT = 500;

export type PaymentChannel = "wechat" | "stripe";

export interface CreditProduct {
  id: string;
  channel: PaymentChannel;
  currency: "CNY" | "USD";
  /** Minor units: fen for CNY, cents for USD. */
  amount: number;
  credits: number;
  nameEn: string;
  nameZh: string;
  featured?: boolean;
}

export const CREDIT_PRODUCTS: readonly CreditProduct[] = [
  { id: "cny_starter", channel: "wechat", currency: "CNY", amount: 990, credits: 12, nameEn: "Starter", nameZh: "尝鲜包" },
  { id: "cny_popular", channel: "wechat", currency: "CNY", amount: 1990, credits: 30, nameEn: "Popular", nameZh: "推荐包", featured: true },
  { id: "cny_season", channel: "wechat", currency: "CNY", amount: 3990, credits: 70, nameEn: "Makeover season", nameZh: "换发季" },
];

export function creditProduct(id: string) {
  return CREDIT_PRODUCTS.find(product => product.id === id);
}

export const OUT_TRADE_NO_PATTERN = /^ns[A-Za-z0-9]{20,30}$/;

export function formatPrice(product: Pick<CreditProduct, "amount" | "currency">) {
  const value = (product.amount / 100).toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
  return product.currency === "CNY" ? `¥${value}` : `$${value}`;
}

/** Message the server signs before Convex grants purchased credits. */
export function fulfillMessage(args: { outTradeNo: string; providerTransactionId: string; amount: number; currency: string; paidAt: number; issuedAt: number }) {
  return JSON.stringify(["newself-payment-fulfill-v1", args.outTradeNo, args.providerTransactionId, args.amount, args.currency, args.paidAt, args.issuedAt]);
}
