import { NextResponse } from "next/server";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { ownedConvex } from "@/lib/convex/server";
import { z } from "zod";
const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const mode = await client.query(api.marketplaceTest.status, {});
    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      const [customer, stylist] = await Promise.all([client.query(api.bookingLifecycle.mine, { role: "customer", paginationOpts: { cursor: null, numItems: 50 } }), client.query(api.bookingLifecycle.mine, { role: "stylist", paginationOpts: { cursor: null, numItems: 50 } })]);
      return NextResponse.json({ customer: customer.page, stylist: stylist.page, productionReady: mode.productionReady }, { headers });
    }
    const bookingId = id as Id<"serviceBookings">;
    const [detail, contact] = await Promise.all([client.query(api.bookingLifecycle.detail, { bookingId }), client.query(api.bookingLifecycle.contacts, { bookingId })]);
    if (!detail) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers });
    const booking = detail.booking;
    const media = booking.role === "stylist" && (booking.status === "confirmed" || booking.status === "completion_pending") ? await client.query(api.marketplaceMedia.forStylist, { requestId: booking.requestId }).catch(() => []) : [];
    return NextResponse.json({ ...detail, contact, media, productionReady: mode.productionReady }, { headers });
  } catch { return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers }); }
}

const base = { bookingId: z.string().min(1).max(128), expectedRevision: z.number().int().nonnegative(), idempotencyKey: z.string().min(16).max(128) };
const plan = z.object({ description: z.string().max(1000), feasibility: z.string().max(500), adjustments: z.string().max(500), included: z.string().max(500), excluded: z.string().max(500), start: z.number().int().safe(), durationMinutes: z.number().int(), price: z.object({ type: z.enum(["fixed", "range"]), minFen: z.number().int().safe(), maxFen: z.number().int().safe() }) });
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), category: z.enum(["schedule", "change_of_plan", "service_dispute", "other"]), note: z.string().max(200).optional(), ...base }),
  z.object({ action: z.literal("complete"), ...base }),
  z.object({ action: z.literal("dispute"), ...base }),
  z.object({ action: z.literal("propose"), plan, ...base }),
  z.object({ action: z.literal("decide"), revisionId: z.string().min(1).max(128), decision: z.enum(["accept", "reject"]), ...base }),
  z.object({ action: z.literal("contact"), contact: z.object({ phone: z.string().max(100).optional(), wechat: z.string().max(100).optional() }), consent: z.boolean(), ...base }),
]);
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN" }, { status: 403, headers });
  try {
    const client = await ownedConvex();
    if (!client) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401, headers });
    const text = await request.text();
    if (text.length > 12000) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const parsed = command.safeParse(JSON.parse(text));
    if (!parsed.success) return NextResponse.json({ error: "INVALID" }, { status: 400, headers });
    const args = parsed.data, common = { bookingId: args.bookingId as Id<"serviceBookings">, expectedRevision: args.expectedRevision, idempotencyKey: args.idempotencyKey };
    let result: unknown;
    if (args.action === "cancel") result = await client.mutation(api.bookingLifecycle.cancel, { ...common, category: args.category, note: args.note });
    else if (args.action === "complete") result = await client.mutation(api.bookingLifecycle.complete, common);
    else if (args.action === "dispute") result = await client.mutation(api.bookingLifecycle.disputeCompletion, common);
    else if (args.action === "propose") result = await client.mutation(api.bookingLifecycle.proposeChange, { ...common, plan: args.plan });
    else if (args.action === "decide") result = await client.mutation(api.bookingLifecycle.decideChange, { ...common, revisionId: args.revisionId as Id<"bookingRevisions">, decision: args.decision });
    else result = await client.mutation(api.bookingLifecycle.updateContact, { ...common, contact: args.contact, consent: args.consent });
    return NextResponse.json({ result }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message.match(/(?:NOT_FOUND|VERSION_CONFLICT|BOOKING_CLOSED|INVALID_TRANSITION|INVALID_CHANGE|INVALID_TIME|INVALID_NOTE|CHANGE_PENDING|CHANGE_EXPIRED|TOO_EARLY|ALREADY_CONFIRMED|TIME_CONFLICT|IDEMPOTENCY_CONFLICT|CONTACT_CONSENT_REQUIRED)/)?.[0] : undefined;
    return NextResponse.json({ error: code ?? "UNAVAILABLE" }, { status: code === "NOT_FOUND" ? 404 : code ? 409 : 503, headers });
  }
}
