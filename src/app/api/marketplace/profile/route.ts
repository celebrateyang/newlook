import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";

const headers = { "Cache-Control": "private, no-store" };
const key = z.string().min(16).max(128);
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), name: z.string().max(50), services: z.array(z.enum(["cut", "perm", "color", "consultation"])), specialties: z.array(z.string()), introduction: z.string().max(1000), referencePrice: z.object({ type: z.enum(["fixed", "range"]), minFen: z.number().int().nonnegative(), maxFen: z.number().int().nonnegative() }).optional(), portfolioIds: z.array(z.string().min(1).max(128)).max(6).optional(), consent: z.boolean(), expectedVersion: z.number(), idempotencyKey: key }),
  z.object({ action: z.literal("submit"), expectedVersion: z.number(), idempotencyKey: key }),
  z.object({ action: z.literal("availability"), accepting: z.boolean(), visible: z.boolean(), expectedVersion: z.number(), idempotencyKey: key }),
]);
const unavailable = () => NextResponse.json({ error: "UNAVAILABLE" }, { status: 503, headers });

export async function GET() {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const [profile, application, mode] = await Promise.all([client.query(api.marketplaceProfiles.mine, {}), client.query(api.stylistApplications.mine, {}), client.query(api.marketplaceTest.status, {})]);
    const cityCode = profile?.approved?.salon.region.cityCode;
    const available = cityCode ? await client.query(api.marketplaceTest.city, { cityCode }) : { offers: false };
    return NextResponse.json({ profile, application, testMode: mode.textOnly, productionReady: mode.productionReady, offersAvailable: available.offers }, { headers });
  } catch { return unavailable(); }
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 16_000) return NextResponse.json({ error: "TOO_LARGE" }, { status: 413, headers });
    let body: unknown;
    try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "INVALID_PROFILE" }, { status: 400, headers }); }
    const parsed = command.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "INVALID_PROFILE" }, { status: 400, headers });
    const { action, ...args } = parsed.data;
    if (action === "save" && "name" in args) await client.mutation(api.marketplaceProfiles.saveDraft, { ...args, portfolioIds: args.portfolioIds as Id<"portfolioAssets">[] | undefined });
    else if (action === "submit") await client.mutation(api.marketplaceProfiles.submit, { expectedVersion: args.expectedVersion, idempotencyKey: args.idempotencyKey });
    else if (action === "availability" && "accepting" in args) await client.mutation(api.marketplaceProfiles.setAvailability, args);
    else return NextResponse.json({ error: "INVALID_PROFILE" }, { status: 400, headers });
    return NextResponse.json({ profile: await client.query(api.marketplaceProfiles.mine, {}) }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:VERSION_CONFLICT|REVIEW_PENDING|NOT_APPROVED|PROFILE_SUSPENDED|CONFIRMED_SALON_REQUIRED|INVALID_PROFILE|NO_DRAFT|PROFILE_HIDDEN|IDEMPOTENCY_CONFLICT)/)?.[0] : undefined;
    if (code) return NextResponse.json({ error: code }, { status: code === "INVALID_PROFILE" ? 400 : 409, headers });
    return unavailable();
  }
}
