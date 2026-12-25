import "server-only";
import { notFound } from "next/navigation";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { api } from "../../../convex/_generated/api";
import { ownedConvex } from "@/lib/convex/server";
import { createR2Client } from "@/lib/r2/client";
import { r2Env } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import type { Money } from "../../../shared/credits";

/** A Convex client for the dashboard admin; anyone else gets a 404. Convex checks every query again. */
export async function requireAdminConvex() {
  const client = await ownedConvex().catch(() => null);
  if (!client || !(await client.query(api.admin.isAdmin, {}).catch(() => false))) notFound();
  return client;
}

/** Short-lived links to private photos and previews, signed only after Convex returned their keys to the admin. */
export async function signImages(keys: string[]) {
  const r2 = createR2Client(), bucket = r2Env().R2_BUCKET_NAME;
  const entries = await Promise.all([...new Set(keys)].map(async (key) => [key, await getSignedUrl(r2, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 })] as const));
  return Object.fromEntries(entries) as Record<string, string>;
}

export async function adminText() {
  const zh = (await getLocale()) === "zh";
  return { zh, tr: (cn: string, en: string) => zh ? cn : en };
}

export type Range = "today" | "7d" | "30d";
export function readRange(value: string | string[] | undefined): Range {
  return value === "today" || value === "30d" ? value : "7d";
}

export function price(amount: number, currency: string) {
  return `${currency === "USD" ? "$" : "¥"}${(amount / 100).toFixed(amount % 100 === 0 ? 0 : 2)}`;
}

/** Shows each currency separately, for example "¥19.90 + $4.99". */
export function money(total: Money) {
  return total.USD ? [...(total.CNY ? [price(total.CNY, "CNY")] : []), price(total.USD, "USD")].join(" + ") : price(total.CNY, "CNY");
}

export function when(time: number | undefined, withTime = true) {
  if (!time) return "—";
  return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) }).format(time);
}

export function seconds(ms: number | null | undefined) {
  return ms === null || ms === undefined ? "—" : `${(ms / 1000).toFixed(1)}s`;
}
