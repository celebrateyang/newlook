import { NextResponse } from "next/server";
import { z } from "zod";
import { ownedConvex } from "@/lib/convex/server";
import { api } from "../../../../../convex/_generated/api";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const requestSchema = z.object({ key: z.string().min(1).max(500), presentation: z.enum(["feminine", "masculine"]) });

/** Saves which advice set the signed-in owner wants for one of their photos. */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid origin" }, { status: 403, headers });
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid presentation" }, { status: 400, headers });
  const convex = await ownedConvex().catch(() => null);
  if (!convex) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers });
  try {
    await convex.mutation(api.advisor.setPresentation, body.data);
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) {
    console.error("Could not save look presentation", error);
    return NextResponse.json({ error: "Could not save this preference." }, { status: 500, headers });
  }
}
