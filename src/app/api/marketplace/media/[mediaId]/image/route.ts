import { auth } from "@clerk/nextjs/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { api } from "../../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
import { r2Env } from "@/lib/env";
import { createR2Client } from "@/lib/r2/client";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export async function GET(_request: Request, { params }: { params: Promise<{ mediaId: string }> }) {
  try {
    const [{ mediaId }, session, client] = await Promise.all([params, auth(), ownedConvex()]);
    if (!session.userId || !client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const secret = process.env.SHARING_SIGNING_SECRET;
    if (!secret || secret.length < 32 || mediaId.length > 128) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
    const issuedAt = Date.now();
    const signature = createHmac("sha256", secret).update(`newself-marketplace-image-v1|${session.userId}|${mediaId}|${issuedAt}`).digest("hex");
    const key = await client.query(api.marketplaceMedia.readKey, { mediaId: mediaId as Id<"requestMedia">, issuedAt, signature });
    if (!key) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers });
    const url = await getSignedUrl(createR2Client(), new GetObjectCommand({ Bucket: r2Env().R2_BUCKET_NAME, Key: key, ResponseCacheControl: "private, no-store" }), { expiresIn: 60 });
    return NextResponse.json({ url }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
