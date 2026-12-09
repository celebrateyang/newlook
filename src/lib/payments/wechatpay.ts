import "server-only";
import crypto from "node:crypto";
import fs from "node:fs/promises";

// WeChat Pay API v3 client (merchant private key signing, platform certificate verification,
// AES-256-GCM resource decryption). Ported from the freesavevideo integration that runs in production.

const API_BASE = process.env.WECHATPAY_API_BASE || "https://api.mch.weixin.qq.com";

function config() {
  return {
    mchId: process.env.WECHATPAY_MCH_ID || "",
    appId: process.env.WECHATPAY_APP_ID || "",
    serialNo: process.env.WECHATPAY_SERIAL_NO || "",
    apiV3Key: process.env.WECHATPAY_API_V3_KEY || "",
    privateKeyPem: (process.env.WECHATPAY_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    privateKeyPath: process.env.WECHATPAY_PRIVATE_KEY_PATH || "",
    notifyUrl: process.env.WECHATPAY_NOTIFY_URL || "https://newself.cc/api/payments/wechat/notify",
  };
}

export function isWechatPayConfigured() {
  const c = config();
  return Boolean(c.mchId && c.appId && c.serialNo && c.apiV3Key && (c.privateKeyPem || c.privateKeyPath));
}

export function wechatMerchant() {
  const c = config();
  return { mchId: c.mchId, appId: c.appId };
}

let privateKey: crypto.KeyObject | undefined;
async function merchantKey() {
  if (privateKey) return privateKey;
  const c = config();
  const pem = c.privateKeyPem || (c.privateKeyPath ? await fs.readFile(c.privateKeyPath, "utf8") : "");
  if (!pem) throw new Error("WECHATPAY_PRIVATE_KEY or WECHATPAY_PRIVATE_KEY_PATH missing");
  privateKey = crypto.createPrivateKey(pem);
  return privateKey;
}

function apiV3Key() {
  const key = Buffer.from(config().apiV3Key, "utf8");
  if (key.length !== 32) throw new Error("WECHATPAY_API_V3_KEY must be exactly 32 bytes");
  return key;
}

export function decryptAes256Gcm(input: { ciphertext: string; nonce: string; associatedData?: string }, key: Buffer = apiV3Key()) {
  const buffer = Buffer.from(input.ciphertext, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(input.nonce, "utf8"));
  if (input.associatedData) decipher.setAAD(Buffer.from(input.associatedData, "utf8"));
  decipher.setAuthTag(buffer.subarray(buffer.length - 16));
  return Buffer.concat([decipher.update(buffer.subarray(0, buffer.length - 16)), decipher.final()]).toString("utf8");
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  if (!isWechatPayConfigured()) throw new Error("WeChat Pay is not configured");
  const c = config();
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = body ? JSON.stringify(body) : "";
  const signature = crypto.createSign("RSA-SHA256").update(`${method}\n${path}\n${timestamp}\n${nonce}\n${payload}\n`).sign(await merchantKey(), "base64");
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Accept: "application/json", "Accept-Language": "zh-CN", "Content-Type": "application/json", "User-Agent": "newself/wechatpay",
      Authorization: `WECHATPAY2-SHA256-RSA2048 mchid="${c.mchId}",nonce_str="${nonce}",timestamp="${timestamp}",serial_no="${c.serialNo}",signature="${signature}"`,
    },
    body: payload || undefined,
    cache: "no-store",
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) as Record<string, unknown> : {};
  if (!response.ok) throw new Error(`WeChat Pay ${response.status}: ${String(data.code ?? "ERROR")} ${String(data.message ?? "")}`.trim());
  return data as T;
}

const platformCerts = new Map<string, string>();
let lastRefresh = 0;
let refreshing: Promise<void> | null = null;

async function refreshPlatformCertificates(force = false) {
  if (!force && Date.now() - lastRefresh < 5 * 60_000) return;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const data = await request<{ data?: Array<{ serial_no?: string; encrypt_certificate?: { ciphertext?: string; nonce?: string; associated_data?: string } }> }>("GET", "/v3/certificates");
    for (const item of data.data ?? []) {
      const enc = item.encrypt_certificate;
      if (!item.serial_no || !enc?.ciphertext || !enc.nonce) continue;
      platformCerts.set(item.serial_no, decryptAes256Gcm({ ciphertext: enc.ciphertext, nonce: enc.nonce, associatedData: enc.associated_data }));
    }
    lastRefresh = Date.now();
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export function verifyWithCertificate(certPem: string, input: { timestamp: string; nonce: string; body: string; signature: string }) {
  try {
    return crypto.createVerify("RSA-SHA256").update(`${input.timestamp}\n${input.nonce}\n${input.body}\n`).verify(certPem, input.signature, "base64");
  } catch {
    return false;
  }
}

/** Returns null when platform certificates cannot be loaded, so the caller can ask WeChat to retry. */
export async function verifyNotification(input: { serial: string | null; signature: string | null; timestamp: string | null; nonce: string | null; body: string }) {
  const { serial, signature, timestamp, nonce } = input;
  if (!serial || !signature || !timestamp || !nonce) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  if (!platformCerts.has(serial)) {
    try { await refreshPlatformCertificates(true); } catch (error) { console.error("WeChat Pay certificate refresh failed", error); return null; }
  }
  const cert = platformCerts.get(serial);
  return cert ? verifyWithCertificate(cert, { timestamp, nonce, body: input.body, signature }) : false;
}

export interface WechatTransaction {
  appid?: string; mchid?: string; out_trade_no?: string; transaction_id?: string; trade_state?: string;
  success_time?: string; amount?: { total?: number; payer_total?: number; currency?: string };
}

export function decryptNotification(body: { resource?: { ciphertext?: string; nonce?: string; associated_data?: string } }) {
  const resource = body.resource;
  if (!resource?.ciphertext || !resource.nonce) throw new Error("WeChat Pay notification missing resource");
  return JSON.parse(decryptAes256Gcm({ ciphertext: resource.ciphertext, nonce: resource.nonce, associatedData: resource.associated_data })) as WechatTransaction;
}

function rfc3339(ms: number) {
  // WeChat expects Beijing time with an explicit offset, e.g. 2026-12-09T18:00:00+08:00.
  return new Date(ms + 8 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, "+08:00");
}

export async function createNativeTransaction(input: { outTradeNo: string; description: string; amount: number; currency: string; expiresAt: number }) {
  void refreshPlatformCertificates().catch(error => console.error("WeChat Pay certificate warmup failed", error));
  const c = config();
  const data = await request<{ code_url?: string }>("POST", "/v3/pay/transactions/native", {
    appid: c.appId, mchid: c.mchId, description: input.description, out_trade_no: input.outTradeNo, notify_url: c.notifyUrl,
    time_expire: rfc3339(input.expiresAt), amount: { total: input.amount, currency: input.currency },
  });
  if (!data.code_url) throw new Error("WeChat Pay response missing code_url");
  return data.code_url;
}

export async function queryTransaction(outTradeNo: string) {
  return request<WechatTransaction>("GET", `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(config().mchId)}`);
}

/** Accepts only successful transactions that belong to this merchant and app. */
export function successfulTransaction(transaction: WechatTransaction) {
  const merchant = wechatMerchant();
  if (transaction.mchid !== merchant.mchId || transaction.appid !== merchant.appId) return { ok: false as const, reason: "merchant_mismatch" };
  if (transaction.trade_state !== "SUCCESS") return { ok: false as const, reason: "not_paid" };
  const amount = transaction.amount?.total;
  if (!transaction.out_trade_no || !transaction.transaction_id || typeof amount !== "number") return { ok: false as const, reason: "incomplete" };
  const paidAt = transaction.success_time ? Date.parse(transaction.success_time) : Number.NaN;
  return { ok: true as const, outTradeNo: transaction.out_trade_no, providerTransactionId: transaction.transaction_id, amount, currency: transaction.amount?.currency || "CNY", paidAt: Number.isFinite(paidAt) ? paidAt : Date.now() };
}
