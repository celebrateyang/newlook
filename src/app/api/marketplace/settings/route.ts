import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import { ownedConvex } from "@/lib/convex/server";
const headers = { "Cache-Control": "private, no-store" };
const common = { reason: z.string().trim().min(1).max(200), expectedVersion: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128) };
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("global"), publishEnabled: z.boolean(), offersEnabled: z.boolean(), ...common }),
  z.object({ action: z.literal("region"), provinceCode: z.string().max(6), cityCode: z.string().max(6), enabled: z.boolean(), ...common }),
]);
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const cityCode = new URL(request.url).searchParams.get("cityCode");
    if (cityCode && !/^\d{4,6}$/.test(cityCode)) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const [settings, region] = await Promise.all([client.query(api.marketplaceAdmin.settings, {}), cityCode ? client.query(api.marketplaceAdmin.region, { cityCode }) : null]);
    return NextResponse.json({ ...settings, region }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 4000) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const parsed = command.safeParse(JSON.parse(text));
    if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const { action, ...args } = parsed.data;
    if (action === "global" && "publishEnabled" in args) await client.mutation(api.marketplaceAdmin.setGlobal, args);
    else if (action === "region" && "cityCode" in args) await client.mutation(api.marketplaceAdmin.setRegion, args);
    else return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:VERSION_CONFLICT|INVALID_REASON|INVALID_REGION|IDEMPOTENCY_CONFLICT)/)?.[0] : undefined;
    return NextResponse.json({ error: code ?? "NOT_FOUND" }, { status: code ? 409 : 404, headers });
  }
}
