import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";

const headers = { "Cache-Control": "private, no-store" };
const schema = z.object({ requestId: z.string(), expectedRequestVersion: z.number().int().nonnegative(), expectedOfferVersion: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128), consent: z.boolean(), contact: z.object({ phone: z.string().optional(), wechat: z.string().optional() }), plan: z.object({ description: z.string(), feasibility: z.string(), adjustments: z.string(), included: z.string(), excluded: z.string(), start: z.number().int(), durationMinutes: z.number().int(), price: z.object({ type: z.enum(["fixed", "range"]), minFen: z.number().int(), maxFen: z.number().int() }) }) });
const failure = () => NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const [mode, mine] = await Promise.all([client.query(api.marketplaceTest.status, {}), client.query(api.marketplaceProfiles.mine, {})]);
    if (!mine?.approved || mine.profile.status !== "approved" || !mine.profile.visible || !mine.profile.accepting) return NextResponse.json({ mode: mode.textOnly || mode.productionReady, productionReady: mode.productionReady, eligible: false, requests: [], offers: [] }, { headers });
    const cityCode = mine.approved.salon.region.cityCode;
    const availability = await client.query(api.marketplaceTest.city, { cityCode });
    if (!availability.offers) return NextResponse.json({ mode: mode.textOnly || mode.productionReady, productionReady: mode.productionReady, eligible: false, requests: [], offers: [] }, { headers });
    const cursor = new URL(request.url).searchParams.get("cursor");
    const requests = await client.query(api.hairRequests.discover, { cityCode, paginationOpts: { cursor, numItems: 20 } });
    const offers = await client.query(api.stylistOffers.currentForRequests, { requestIds: requests.page.map(item => item._id) });
    return NextResponse.json({ mode: true, photoTest: mode.photoTest, productionReady: mode.productionReady, eligible: true, requests: requests.page, cursor: requests.continueCursor, isDone: requests.isDone, offers }, { headers });
  } catch { return failure(); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 12_000) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    let body: unknown; try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "INVALID" }, { status: 400, headers }); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    return NextResponse.json(await client.mutation(api.stylistOffers.submit, { ...parsed.data, requestId: parsed.data.requestId as Id<"hairRequests"> }), { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:NOT_FOUND|MARKETPLACE_CLOSED|NOT_ELIGIBLE|VERSION_CONFLICT|INVALID_TIME|INVALID_OFFER|CONTACT_CONSENT_REQUIRED|OFFER_LIMIT|OFFER_DAILY_LIMIT|IMAGES_NOT_AVAILABLE)/)?.[0] : undefined;
    return code ? NextResponse.json({ error: code }, { status: code === "NOT_FOUND" ? 404 : 409, headers }) : failure();
  }
}
