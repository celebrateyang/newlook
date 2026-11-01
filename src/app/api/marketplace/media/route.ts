import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";

const headers = { "Cache-Control": "private, no-store" };
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("attach"), requestId: z.string().min(1).max(128), expectedVersion: z.number().int().nonnegative(), purpose: z.enum(["target", "current"]), uploadId: z.string().max(128).optional(), resultId: z.string().max(128).optional(), idempotencyKey: z.string().min(16).max(128) }),
  z.object({ action: z.literal("detach"), mediaId: z.string().min(1).max(128), expectedVersion: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128) }),
  z.object({ action: z.literal("request"), mediaId: z.string().min(1).max(128), idempotencyKey: z.string().min(16).max(128) }),
  z.object({ action: z.literal("decide"), grantId: z.string().min(1).max(128), approve: z.boolean(), idempotencyKey: z.string().min(16).max(128) }),
]);
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const id = new URL(request.url).searchParams.get("requestId");
    if (!id || id.length > 128) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const requestId = id as Id<"hairRequests">;
    const [media, grants] = await Promise.all([client.query(api.marketplaceMedia.mine, { requestId }), client.query(api.marketplaceMedia.requestsMine, { requestId })]);
    return NextResponse.json({ media, grants }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 4000) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const data = command.safeParse(JSON.parse(text));
    if (!data.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const { action, ...args } = data.data;
    if (action === "attach" && "requestId" in args) return NextResponse.json(await client.mutation(api.marketplaceMedia.attach, { ...args, requestId: args.requestId as Id<"hairRequests">, uploadId: args.uploadId as Id<"uploads"> | undefined, resultId: args.resultId as Id<"generationResults"> | undefined }), { headers });
    if (action === "detach" && "mediaId" in args && "expectedVersion" in args) return NextResponse.json(await client.mutation(api.marketplaceMedia.detach, { ...args, mediaId: args.mediaId as Id<"requestMedia"> }), { headers });
    if (action === "request" && "mediaId" in args) return NextResponse.json(await client.mutation(api.marketplaceMedia.requestCurrent, { ...args, mediaId: args.mediaId as Id<"requestMedia"> }), { headers });
    if (action === "decide" && "grantId" in args) return NextResponse.json(await client.mutation(api.marketplaceMedia.decideCurrent, { ...args, grantId: args.grantId as Id<"requestPhotoGrants"> }), { headers });
    return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:NOT_FOUND|INVALID_MEDIA|VERSION_CONFLICT|REQUEST_CLOSED|MEDIA_LIMIT|MEDIA_ALREADY_ATTACHED|PHOTO_REQUEST_EXISTS|PHOTO_REQUEST_EXPIRED|IDEMPOTENCY_CONFLICT)/)?.[0] : undefined;
    return NextResponse.json({ error: code ?? "UNAVAILABLE" }, { status: code === "NOT_FOUND" ? 404 : code ? 409 : 503, headers });
  }
}
