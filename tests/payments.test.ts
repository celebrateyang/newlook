import { createCipheriv, createHmac, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { fulfillMessage, formatPrice, PAID_CREDIT_VALIDITY_MS } from "../shared/credits";

vi.mock("server-only", () => ({}));

const modules = {
  "../convex/_generated/server.js": () => import("../convex/_generated/server"),
  "../convex/payments.ts": () => import("../convex/payments"),
  "../convex/generations.ts": () => import("../convex/generations"),
  "../convex/privacy.ts": () => import("../convex/privacy"),
  "../convex/mediaCleanup.ts": () => import("../convex/mediaCleanup"),
};
const SECRET = "s".repeat(40);
const NOW = new Date("2026-12-09T04:00:00Z").getTime();
const provider = { provider: "openai", model: "test", promptVersion: "test" };
const tradeNo = (n: number) => `ns${String(n).padStart(24, "A")}`;

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); vi.stubEnv("SHARING_SIGNING_SECRET", SECRET); for (const key of ["CLOUDFLARE_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"]) vi.stubEnv(key, "test"); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

function signed(outTradeNo: string, amount = 1990, currency = "CNY", providerTransactionId = "4200000000000000001") {
  const args = { outTradeNo, providerTransactionId, amount, currency, paidAt: NOW, issuedAt: Date.now() };
  return { ...args, signature: createHmac("sha256", SECRET).update(fulfillMessage(args)).digest("hex") };
}

async function setup() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity({ subject: "owner" });
  await t.run(async ctx => {
    const userId = await ctx.db.insert("users", { clerkId: "owner", locale: "zh", credits: 0, createdAt: NOW });
    await ctx.db.insert("uploads", { userId, type: "original", r2Key: "uploads/user_owner/original_test.jpg", mimeType: "image/jpeg", size: 100, createdAt: NOW });
  });
  return { t, owner };
}

test("prices format without trailing zeros", () => {
  expect([formatPrice({ amount: 990, currency: "CNY" }), formatPrice({ amount: 1000, currency: "CNY" }), formatPrice({ amount: 499, currency: "USD" })]).toEqual(["¥9.9", "¥10", "$4.99"]);
});

test("orders accept only server-defined packs and well-formed order numbers", async () => {
  const { owner, t } = await setup();
  await expect(t.mutation(api.payments.createOrder, { productId: "cny_popular", outTradeNo: tradeNo(1), provider: "wechat" })).rejects.toThrow("Unauthenticated");
  await expect(owner.mutation(api.payments.createOrder, { productId: "free", outTradeNo: tradeNo(1), provider: "wechat" })).rejects.toThrow("INVALID_PRODUCT");
  await expect(owner.mutation(api.payments.createOrder, { productId: "cny_popular", outTradeNo: "bad", provider: "wechat" })).rejects.toThrow("Invalid order number");
  expect(await owner.mutation(api.payments.createOrder, { productId: "cny_popular", outTradeNo: tradeNo(1), provider: "wechat" })).toMatchObject({ amount: 1990, currency: "CNY", credits: 30 });
  expect(await owner.query(api.payments.orderMine, { outTradeNo: tradeNo(1) })).toMatchObject({ status: "pending", credits: 30 });
  expect(await t.withIdentity({ subject: "other" }).query(api.payments.orderMine, { outTradeNo: tradeNo(1) })).toBeNull();
});

test("unpaid orders are rate limited per hour", async () => {
  const { owner } = await setup();
  for (let i = 0; i < 10; i++) await owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: tradeNo(i), provider: "wechat" });
  await expect(owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: tradeNo(99), provider: "wechat" })).rejects.toThrow("TOO_MANY_ORDERS");
  vi.setSystemTime(NOW + 3_600_001);
  await owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: tradeNo(99), provider: "wechat" });
});

test("fulfillment requires the server signature, grants once and rejects amount mismatches", async () => {
  const { owner, t } = await setup();
  await owner.mutation(api.payments.createOrder, { productId: "cny_popular", outTradeNo: tradeNo(1), provider: "wechat" });
  await expect(t.mutation(api.payments.fulfill, { ...signed(tradeNo(1)), signature: "0".repeat(64) })).rejects.toThrow("INVALID_PROOF");
  await expect(t.mutation(api.payments.fulfill, { ...signed(tradeNo(1)), amount: 1 })).rejects.toThrow("INVALID_PROOF");
  expect(await t.mutation(api.payments.fulfill, signed(tradeNo(1), 1))).toMatchObject({ ok: false, code: "AMOUNT_MISMATCH" });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ paid: 0 });
  expect(await t.mutation(api.payments.fulfill, signed(tradeNo(1)))).toMatchObject({ ok: true, code: "PAID" });
  expect(await t.mutation(api.payments.fulfill, signed(tradeNo(1)))).toMatchObject({ ok: true, code: "ALREADY_PAID" });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ paid: 30, gift: 3, paidExpiresAt: NOW + PAID_CREDIT_VALIDITY_MS, remaining: 34 });
  expect(await owner.query(api.payments.orderMine, { outTradeNo: tradeNo(1) })).toMatchObject({ status: "paid" });
  expect(await t.mutation(api.payments.fulfill, signed(tradeNo(2)))).toMatchObject({ ok: false, code: "ORDER_NOT_FOUND" });
  const purchases = await t.run(ctx => ctx.db.query("creditTransactions").collect());
  expect(purchases.filter(entry => entry.reason === "purchase")).toHaveLength(1);
});

test("paid credits are spent after free ones, refunded on failure and expire after a year", async () => {
  const { owner, t } = await setup();
  await owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: tradeNo(1), provider: "wechat" });
  await t.mutation(api.payments.fulfill, signed(tradeNo(1), 990));
  for (let i = 0; i < 4; i++) await owner.mutation(api.generations.start, { uploadKey: "uploads/user_owner/original_test.jpg", styleSlug: "french-bob", ...provider });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ daily: { remaining: 0 }, gift: 0, paid: 12 });
  const paidGeneration = await owner.mutation(api.generations.start, { uploadKey: "uploads/user_owner/original_test.jpg", styleSlug: "french-bob", ...provider });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ paid: 11 });
  await owner.mutation(api.generations.fail, { generationId: paidGeneration, durationMs: 1, errorCode: "test" });
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ paid: 12 });
  vi.setSystemTime(NOW + PAID_CREDIT_VALIDITY_MS + 1);
  expect(await owner.query(api.generations.quotaMine, {})).toMatchObject({ paid: 0, daily: { remaining: 1 } });
  await owner.mutation(api.generations.start, { uploadKey: "uploads/user_owner/original_test.jpg", styleSlug: "french-bob", ...provider });
  await expect(owner.mutation(api.generations.start, { uploadKey: "uploads/user_owner/original_test.jpg", styleSlug: "french-bob", ...provider })).rejects.toThrow("NO_GENERATION_CREDITS");
});

test("account deletion keeps paid orders without the user link and removes unpaid ones", async () => {
  const { owner, t } = await setup();
  await owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: tradeNo(1), provider: "wechat" });
  await owner.mutation(api.payments.createOrder, { productId: "cny_starter", outTradeNo: tradeNo(2), provider: "wechat" });
  await t.mutation(api.payments.fulfill, signed(tradeNo(1), 990));
  await owner.mutation(api.privacy.erase, { scope: "account" });
  const orders = await t.run(ctx => ctx.db.query("orders").collect());
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ outTradeNo: tradeNo(1), status: "paid" });
  expect(orders[0].userId).toBeUndefined();
  expect(await t.run(ctx => ctx.db.query("creditBalances").collect())).toHaveLength(0);
  expect(await t.run(ctx => ctx.db.query("creditTransactions").collect())).toHaveLength(0);
});

test("WeChat Pay notifications verify and decrypt with the merchant keys", async () => {
  const { decryptAes256Gcm, verifyWithCertificate } = await import("../src/lib/payments/wechatpay");
  const key = randomBytes(32), nonce = "abcdefghijkl", plaintext = JSON.stringify({ trade_state: "SUCCESS" });
  const cipher = createCipheriv("aes-256-gcm", key, Buffer.from(nonce)); cipher.setAAD(Buffer.from("transaction"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64");
  expect(decryptAes256Gcm({ ciphertext, nonce, associatedData: "transaction" }, key)).toBe(plaintext);
  expect(() => decryptAes256Gcm({ ciphertext, nonce, associatedData: "tampered" }, key)).toThrow();
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const body = '{"id":"evt"}', timestamp = "1765252800", nonceStr = "n";
  const signature = createSign("RSA-SHA256").update(`${timestamp}\n${nonceStr}\n${body}\n`).sign(privateKey, "base64");
  const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
  expect(verifyWithCertificate(pem, { timestamp, nonce: nonceStr, body, signature })).toBe(true);
  expect(verifyWithCertificate(pem, { timestamp, nonce: nonceStr, body: '{"id":"forged"}', signature })).toBe(false);
});

test("only successful transactions for this merchant are accepted", async () => {
  vi.stubEnv("WECHATPAY_MCH_ID", "1900000001"); vi.stubEnv("WECHATPAY_APP_ID", "wx123");
  const { successfulTransaction } = await import("../src/lib/payments/wechatpay");
  const paid = { mchid: "1900000001", appid: "wx123", out_trade_no: tradeNo(1), transaction_id: "42", trade_state: "SUCCESS", success_time: "2026-12-09T12:00:00+08:00", amount: { total: 990, currency: "CNY" } };
  expect(successfulTransaction(paid)).toMatchObject({ ok: true, amount: 990, paidAt: NOW });
  expect(successfulTransaction({ ...paid, mchid: "other" })).toMatchObject({ ok: false, reason: "merchant_mismatch" });
  expect(successfulTransaction({ ...paid, trade_state: "NOTPAY" })).toMatchObject({ ok: false, reason: "not_paid" });
});
