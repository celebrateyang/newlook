import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { requestInputSchema } from "../../../../../shared/marketplace/request";
import { ownedConvex } from "@/lib/convex/server";

const headers = { "Cache-Control": "private, no-store" };
const meta = { expectedVersion: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128) };
const command = z.union([
  z.object({ action: z.literal("save"), requestId: z.string().max(128).optional(), data: requestInputSchema, ...meta }),
  z.object({ action: z.literal("publish"), requestId: z.string().max(128), audienceConsent: z.boolean(), targetConsent: z.boolean().optional(), ...meta }),
  z.object({ action: z.literal("close"), requestId: z.string().max(128), ...meta }),
  z.object({ action: z.literal("delete"), requestId: z.string().max(128), ...meta }),
]);
const failure = () => NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });

export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const cursor = new URL(request.url).searchParams.get("cursor");
    const [data, mode] = await Promise.all([client.query(api.hairRequests.mine, { paginationOpts: { cursor, numItems: 20 } }), client.query(api.marketplaceTest.status, {})]);
    return NextResponse.json({ ...data, testMode: mode.textOnly, photoTest: mode.photoTest, productionReady: mode.productionReady }, { headers });
  } catch { return failure(); }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 16_000) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413, headers });
    let body: unknown;
    try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400, headers }); }
    const parsed = command.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400, headers });
    const cmd = parsed.data;
    if (cmd.action === "save") return NextResponse.json(await client.mutation(api.hairRequests.save, { ...cmd.data, requestId: cmd.requestId as Id<"hairRequests"> | undefined, expectedVersion: cmd.expectedVersion, idempotencyKey: cmd.idempotencyKey }), { headers });
    const args = { requestId: cmd.requestId as Id<"hairRequests">, expectedVersion: cmd.expectedVersion, idempotencyKey: cmd.idempotencyKey };
    if (cmd.action === "publish") await client.mutation(api.hairRequests.publish, { ...args, audienceConsent: cmd.audienceConsent, targetConsent: cmd.targetConsent });
    else if (cmd.action === "close") await client.mutation(api.hairRequests.close, args);
    else await client.mutation(api.hairRequests.deleteDraft, args);
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:VERSION_CONFLICT|MARKETPLACE_CLOSED|REQUEST_CLOSED|REQUEST_EXPIRED|REQUEST_LIMIT|INVALID_REQUEST|INVALID_MEDIA|IMAGES_NOT_AVAILABLE|TARGET_CONSENT_REQUIRED|IDEMPOTENCY_CONFLICT|NOT_FOUND)/)?.[0] : undefined;
    return code ? NextResponse.json({ error: code }, { status: code === "INVALID_REQUEST" ? 400 : code === "NOT_FOUND" ? 404 : 409, headers }) : failure();
  }
}
