import { createHmac } from "node:crypto";
import { convexTest } from "convex-test";
import { getFunctionName } from "convex/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { creditProduct } from "../shared/credits";
import { GET as getOrder } from "../src/app/api/payments/orders/[outTradeNo]/route";
import { POST as postCheckout } from "../src/app/api/payments/stripe/checkout/route";
import { POST as postWebhook } from "../src/app/api/payments/stripe/webhook/route";

const mocks = vi.hoisted(() => ({ mutation: vi.fn(), query: vi.fn(), signedIn: true, create: vi.fn(), retrieve: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/convex/server", () => {
  const client = { mutation: mocks.mutation, query: mocks.query };
  return { publicConvex: () => client, ownedConvex: async () => mocks.signedIn ? client : null };
});
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
// Keep Stripe's real webhook verification; only network calls are replaced.
vi.mock("stripe", async (load) => {
  const { default: Real } = await load<typeof import("stripe")>();
  return { default: class { webhooks = new Real("sk_test_x").webhooks; checkout = { sessions: { create: mocks.create, retrieve: mocks.retrieve } }; } };
});

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/payments.ts": () => import("../convex/payments"),
  "../convex/generations.ts": () => import("../convex/generations"),
};
const WEBHOOK_SECRET = "whsec_test", TRADE_NO = `ns${"A".repeat(24)}`, SESSION_ID = "cs_test_abcdefghijkl";
const session = { id: SESSION_ID, object: "checkout.session", client_reference_id: TRADE_NO, metadata: { app: "newself" }, payment_status: "paid", amount_total: 499, currency: "usd", payment_intent: "pi_123" };

function mutationArgs(name: string) { return mocks.mutation.mock.calls.filter(([ref]) => getFunctionName(ref) === name).map(([, args]) => args); }

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x"); vi.stubEnv("STRIPE_WEBHOOK_SECRET", WEBHOOK_SECRET); vi.stubEnv("SHARING_SIGNING_SECRET", "s".repeat(40));
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.signedIn = true;
  mocks.mutation.mockReset().mockImplementation(async (ref, args) => getFunctionName(ref) === "payments:createOrder"
    ? { outTradeNo: args.outTradeNo, amount: 499, currency: "USD", credits: 30, expiresAt: 1_800_000_000_000 }
    : { ok: true, code: "PAID" });
  mocks.query.mockReset();
  mocks.create.mockReset().mockResolvedValue({ id: SESSION_ID, url: "https://checkout.stripe.com/c/pay/test" });
  mocks.retrieve.mockReset().mockResolvedValue(session);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function deliver(type: string, object: object, secret = WEBHOOK_SECRET) {
  const body = JSON.stringify({ id: "evt_1", object: "event", type, created: 1_790_000_000, data: { object } });
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return postWebhook(new Request("https://newself.cc/api/payments/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": `t=${timestamp},v1=${signature}` } }));
}

async function checkout(productId: string, origin = "https://newself.cc") {
  return postCheckout(new Request("https://newself.cc/api/payments/stripe/checkout", { method: "POST", body: JSON.stringify({ productId }), headers: { origin } }));
}

test("a signed paid webhook hands the exact amount to fulfillment", async () => {
  expect((await deliver("checkout.session.completed", session)).status).toBe(200);
  expect(mutationArgs("payments:fulfill")).toMatchObject([{ outTradeNo: TRADE_NO, providerTransactionId: "pi_123", amount: 499, currency: "USD", paidAt: 1_790_000_000_000 }]);
});

test("a payment in local currency is still checked against the dollar price", async () => {
  expect((await deliver("checkout.session.completed", { ...session, presentment_details: { presentment_amount: 485, presentment_currency: "eur" } })).status).toBe(200);
  expect(mutationArgs("payments:fulfill")).toMatchObject([{ amount: 499, currency: "USD" }]);
});

test("forged, unpaid and unrelated webhooks grant nothing", async () => {
  expect((await deliver("checkout.session.completed", session, "whsec_wrong")).status).toBe(400);
  expect((await deliver("checkout.session.completed", { ...session, payment_status: "unpaid" })).status).toBe(200);
  expect((await deliver("checkout.session.completed", { ...session, metadata: {} })).status).toBe(200);
  expect((await deliver("checkout.session.expired", session)).status).toBe(200);
  expect(mutationArgs("payments:fulfill")).toHaveLength(0);
  expect((await deliver("checkout.session.async_payment_succeeded", session)).status).toBe(200);
  expect(mutationArgs("payments:fulfill")).toHaveLength(1);
});

test("Stripe retries when credits could not be granted, but not for a recorded mismatch", async () => {
  mocks.mutation.mockRejectedValueOnce(new Error("offline"));
  expect((await deliver("checkout.session.completed", session)).status).toBe(500);
  mocks.mutation.mockResolvedValueOnce({ ok: false, code: "ORDER_NOT_FOUND" });
  expect((await deliver("checkout.session.completed", session)).status).toBe(500);
  mocks.mutation.mockResolvedValueOnce({ ok: false, code: "AMOUNT_MISMATCH" });
  expect((await deliver("checkout.session.completed", session)).status).toBe(200);
});

test("checkout charges the server price and returns to the pricing page", async () => {
  const response = await checkout("usd_starter");
  expect(await response.json()).toEqual({ url: "https://checkout.stripe.com/c/pay/test" });
  const [params] = mocks.create.mock.calls[0], outTradeNo = params.client_reference_id;
  expect(params).toMatchObject({ mode: "payment", adaptive_pricing: { enabled: true }, line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 499 } }], success_url: `https://newself.cc/en/pricing?order=${outTradeNo}`, cancel_url: "https://newself.cc/en/pricing" });
  expect(mutationArgs("payments:attachStripeSession")).toEqual([{ outTradeNo, sessionId: SESSION_ID }]);
});

test("checkout refuses other origins, WeChat packs, signed-out users and missing keys", async () => {
  expect((await checkout("usd_starter", "https://evil.example")).status).toBe(403);
  expect((await checkout("cny_starter")).status).toBe(400);
  mocks.signedIn = false;
  expect((await checkout("usd_starter")).status).toBe(401);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
  expect((await checkout("usd_starter")).status).toBe(503);
  expect(mocks.create).not.toHaveBeenCalled();
});

test("a late webhook is covered by looking the session up", async () => {
  const order = { outTradeNo: TRADE_NO, provider: "stripe", status: "pending", credits: 30, checkoutSessionId: SESSION_ID };
  mocks.query.mockResolvedValueOnce(order).mockResolvedValueOnce({ ...order, status: "paid" });
  const response = await getOrder(new Request(`https://newself.cc/api/payments/orders/${TRADE_NO}?sync=1`), { params: Promise.resolve({ outTradeNo: TRADE_NO }) });
  const body = await response.json();
  expect(body.status).toBe("paid");
  expect(body).not.toHaveProperty("checkoutSessionId");
  expect(mocks.retrieve).toHaveBeenCalledWith(SESSION_ID);
  expect(mutationArgs("payments:fulfill")).toHaveLength(1);
});

test("Convex keeps the channels apart and lets only the buyer attach a session", async () => {
  const t = convexTest(schema, modules), owner = t.withIdentity({ subject: "owner" }), other = t.withIdentity({ subject: "other" });
  await expect(owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: TRADE_NO, provider: "stripe" })).rejects.toThrow("INVALID_PRODUCT");
  expect(await owner.mutation(api.payments.createOrder, { productId: "usd_starter", outTradeNo: TRADE_NO, provider: "stripe" })).toMatchObject({ amount: creditProduct("usd_starter")!.amount, currency: "USD", credits: 30 });
  await expect(other.mutation(api.payments.attachStripeSession, { outTradeNo: TRADE_NO, sessionId: SESSION_ID })).rejects.toThrow("Order not found");
  await expect(owner.mutation(api.payments.attachStripeSession, { outTradeNo: TRADE_NO, sessionId: "bad" })).rejects.toThrow("Order not found");
  await owner.mutation(api.payments.attachStripeSession, { outTradeNo: TRADE_NO, sessionId: SESSION_ID });
  expect(await owner.query(api.payments.orderMine, { outTradeNo: TRADE_NO })).toMatchObject({ provider: "stripe", checkoutSessionId: SESSION_ID });
});
