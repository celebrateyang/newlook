import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const cursor = new URL(request.url).searchParams.get("cursor");
    return NextResponse.json(await client.query(api.marketplaceNotifications.mine, { paginationOpts: { cursor, numItems: 25 } }), { headers });
  } catch { return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const data = z.object({ id: z.string().min(1).max(128) }).safeParse(await request.json());
    if (!data.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    await client.mutation(api.marketplaceNotifications.markRead, { notificationId: data.data.id as Id<"notifications"> });
    return NextResponse.json({ ok: true }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
