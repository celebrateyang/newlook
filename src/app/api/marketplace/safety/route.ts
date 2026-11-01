import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
const headers = { "Cache-Control": "private, no-store" };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("report"), bookingId: z.string().min(1).max(128), category: z.enum(["false_profile", "harassment", "no_show", "service_dispute", "other"]), details: z.string().max(500), idempotencyKey: z.string().min(16).max(128) }),
  z.object({ action: z.literal("block"), bookingId: z.string().min(1).max(128) }),
  z.object({ action: z.literal("resolve"), reportId: z.string().min(1).max(128), resolution: z.string().trim().min(1).max(500), idempotencyKey: z.string().min(16).max(128) }),
]);
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const cursor = new URL(request.url).searchParams.get("cursor");
    return NextResponse.json(await client.query(api.marketplaceSafety.pendingReports, { paginationOpts: { cursor, numItems: 20 } }), { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 4000) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const parsed = schema.safeParse(JSON.parse(text));
    if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const cmd = parsed.data;
    if (cmd.action === "report") await client.mutation(api.marketplaceSafety.reportBooking, { bookingId: cmd.bookingId as Id<"serviceBookings">, category: cmd.category, details: cmd.details, idempotencyKey: cmd.idempotencyKey });
    else if (cmd.action === "block") await client.mutation(api.marketplaceSafety.blockFromBooking, { bookingId: cmd.bookingId as Id<"serviceBookings"> });
    else await client.mutation(api.marketplaceSafety.resolveReport, { reportId: cmd.reportId as Id<"marketplaceReports">, resolution: cmd.resolution, idempotencyKey: cmd.idempotencyKey });
    return NextResponse.json({ ok: true }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
