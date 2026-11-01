import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";

const headers = { "Cache-Control": "private, no-store" };
const base = { profileId: z.string().max(128), reason: z.string().trim().min(1).max(200), expectedVersion: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128) };
const schema = z.discriminatedUnion("action", [z.object({ ...base, action: z.literal("review"), versionId: z.string().max(128), decision: z.enum(["approved", "rejected"]) }), z.object({ ...base, action: z.literal("suspend") })]);
const denied = () => NextResponse.json({ error: "NOT_AVAILABLE" }, { status: 404, headers });

export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const url = new URL(request.url), cursor = url.searchParams.get("cursor");
    const page = url.searchParams.get("view") === "approved" ? await client.query(api.marketplaceProfiles.approved, { paginationOpts: { numItems: 20, cursor } }) : await client.query(api.marketplaceProfiles.pending, { paginationOpts: { numItems: 20, cursor } });
    return NextResponse.json(page, { headers });
  } catch { return denied(); }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 4000) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413, headers });
    let body: unknown;
    try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "INVALID" }, { status: 400, headers }); }
    const result = schema.safeParse(body);
    if (!result.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const { action, ...data } = result.data;
    if (action === "review" && "versionId" in data) await client.mutation(api.marketplaceProfiles.review, { ...data, profileId: data.profileId as Id<"stylistProfiles">, versionId: data.versionId as Id<"stylistProfileVersions"> });
    else if (action === "suspend") await client.mutation(api.marketplaceProfiles.suspend, { profileId: data.profileId as Id<"stylistProfiles">, reason: data.reason, expectedVersion: data.expectedVersion, idempotencyKey: data.idempotencyKey });
    return NextResponse.json({ ok: true }, { headers });
  } catch { return denied(); }
}
