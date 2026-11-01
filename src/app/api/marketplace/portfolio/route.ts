import { createHmac } from "node:crypto";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { auth } from "@clerk/nextjs/server";
import sharp from "sharp";
import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
import { createR2Client } from "@/lib/r2/client";
import { r2Env } from "@/lib/env";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const complete = z.object({ action: z.literal("complete"), key: z.string().max(500), mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), size: z.number().int().positive().max(10 * 1024 * 1024), kind: z.enum(["real", "ai"]), consent: z.literal(true) });
const revoke = z.object({ action: z.literal("revoke"), assetId: z.string().min(1).max(128) });
export async function GET() {
  try { const client = await ownedConvex(); if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers }); return NextResponse.json({ assets: await client.query(api.marketplacePortfolio.mine, {}) }, { headers }); }
  catch { return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const [session, client] = await Promise.all([auth(), ownedConvex()]);
    if (!session.userId || !client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const body = await request.json().catch(() => null), remove = revoke.safeParse(body);
    if (remove.success) { await client.mutation(api.marketplacePortfolio.revoke, { assetId: remove.data.assetId as Id<"portfolioAssets"> }); return NextResponse.json({ ok: true }, { headers }); }
    const parsed = complete.safeParse(body);
    if (!parsed.success || !parsed.data.key.startsWith(`portfolios/user_${session.userId}/portfolio_`)) return NextResponse.json({ error: "INVALID_MEDIA" }, { status: 400, headers });
    const { key, mimeType, size, kind, consent } = parsed.data;
    const object = await createR2Client().send(new GetObjectCommand({ Bucket: r2Env().R2_BUCKET_NAME, Key: key }));
    if (!object.Body || object.ContentLength !== size || object.ContentType !== mimeType) return NextResponse.json({ error: "INVALID_MEDIA" }, { status: 400, headers });
    const data = await object.Body.transformToByteArray();
    if (data.byteLength !== size) return NextResponse.json({ error: "INVALID_MEDIA" }, { status: 400, headers });
    const metadata = await sharp(data, { limitInputPixels: 40_000_000, animated: true }).metadata();
    const formats = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
    if (!metadata.format || !(metadata.format in formats) || formats[metadata.format as keyof typeof formats] !== mimeType || !metadata.width || !metadata.height || (metadata.pages ?? 1) !== 1) return NextResponse.json({ error: "INVALID_MEDIA" }, { status: 400, headers });
    await sharp(data, { limitInputPixels: 40_000_000 }).stats();
    const { width, height } = metadata, issuedAt = Date.now(), secret = process.env.SHARING_SIGNING_SECRET;
    if (!secret || secret.length < 32) throw new Error("Missing signing secret");
    const signature = createHmac("sha256", secret).update(JSON.stringify(["newself-portfolio-register-v1", session.userId, key, mimeType, size, width, height, kind, consent, issuedAt])).digest("hex");
    const assetId = await client.mutation(api.marketplacePortfolio.register, { key, mimeType, size, width, height, kind, consent, issuedAt, signature });
    return NextResponse.json({ assetId }, { headers });
  } catch { return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers }); }
}
