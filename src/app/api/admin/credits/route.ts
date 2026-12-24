import { NextResponse } from "next/server";
import { ConvexError } from "convex/values";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
import { MAX_MANUAL_GRANT } from "../../../../../shared/credits";

const headers = { "Cache-Control": "private, no-store" };
const schema = z.object({ userId: z.string().min(1).max(128), credits: z.number().int().min(1).max(MAX_MANUAL_GRANT), requestId: z.string().uuid() });

/** Adds free generations to an account. Convex checks that the caller is the dashboard admin. */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const result = await client.mutation(api.admin.giftCredits, { ...body.data, userId: body.data.userId as Id<"users"> });
    return NextResponse.json(result, { headers });
  } catch (error) {
    // Non-admins get the same 404 as the dashboard pages.
    if (error instanceof ConvexError) return NextResponse.json({ error: error.data === "USER_NOT_FOUND" ? "USER_NOT_FOUND" : "NOT_AVAILABLE" }, { status: 404, headers });
    return NextResponse.json({ error: "UNAVAILABLE" }, { status: 502, headers });
  }
}
