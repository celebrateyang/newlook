import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
const headers = { "Cache-Control": "private, no-store" };
const schema = z.object({ requestId: z.string(), offerId: z.string(), expectedRequestVersion: z.number().int().nonnegative(), expectedOfferVersion: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128), consent: z.boolean(), contact: z.object({ phone: z.string().optional(), wechat: z.string().optional() }) });
const failure = () => NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const requestId = new URL(request.url).searchParams.get("requestId");
    if (!requestId) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const data = await client.query(api.stylistOffers.forRequest, { requestId: requestId as Id<"hairRequests">, paginationOpts: { cursor: null, numItems: 20 } });
    return NextResponse.json({ offers: data.page }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 4000) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    let body: unknown; try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "INVALID" }, { status: 400, headers }); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const bookingId = await client.mutation(api.serviceBookings.accept, { ...parsed.data, requestId: parsed.data.requestId as Id<"hairRequests">, offerId: parsed.data.offerId as Id<"stylistOffers"> });
    return NextResponse.json({ bookingId }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:NOT_FOUND|MARKETPLACE_CLOSED|VERSION_CONFLICT|OFFER_EXPIRED|ALREADY_BOOKED|STYLIST_UNAVAILABLE|TIME_CONFLICT|INVALID_TIME|CONTACT_CONSENT_REQUIRED|IMAGES_NOT_AVAILABLE)/)?.[0] : undefined;
    return code ? NextResponse.json({ error: code }, { status: code === "NOT_FOUND" ? 404 : 409, headers }) : failure();
  }
}
