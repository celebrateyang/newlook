import { createHmac } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { api } from "../../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
import { createR2Client } from "@/lib/r2/client";
import { r2Env } from "@/lib/env";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export async function GET(_request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  try {
    const [{ assetId }, session, client] = await Promise.all([params, auth(), ownedConvex()]);
    const secret = process.env.SHARING_SIGNING_SECRET;
    if (!session.userId || !client || !secret || secret.length < 32 || assetId.length > 128) return new Response(null, { status: 404, headers });
    const issuedAt = Date.now(), signature = createHmac("sha256", secret).update(`newself-portfolio-read-v1|${session.userId}|${assetId}|${issuedAt}`).digest("hex");
    const key = await client.query(api.marketplacePortfolio.readKey, { assetId: assetId as Id<"portfolioAssets">, issuedAt, signature });
    if (!key) return new Response(null, { status: 404, headers });
    const url = await getSignedUrl(createR2Client(), new GetObjectCommand({ Bucket: r2Env().R2_BUCKET_NAME, Key: key, ResponseCacheControl: "private, no-store" }), { expiresIn: 60 });
    return NextResponse.redirect(url, { headers });
  } catch { return new Response(null, { status: 404, headers }); }
}
