import { NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import { ownedConvex } from "@/lib/convex/server";
import { sameOrigin } from "@/lib/shares/anonymous";
import { ACQUISITION_SIGNUP_WINDOW_MS, sanitizeAcquisition } from "../../../../shared/acquisition";
import { api } from "../../../../convex/_generated/api";

const headers = { "Cache-Control": "private, no-store" };

// Stores the browser's first-touch source for a newly created account. Older accounts are acknowledged without storing.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid request" }, { status: 403, headers });
  const acquisition = sanitizeAcquisition(await request.json().catch(() => null));
  if (!acquisition) return NextResponse.json({ error: "Invalid acquisition" }, { status: 400, headers });
  try {
    const convex = await ownedConvex();
    const user = convex ? await currentUser() : null;
    if (!convex || !user) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers });
    if (Date.now() - user.createdAt > ACQUISITION_SIGNUP_WINDOW_MS) return NextResponse.json({ recorded: false }, { headers });
    const result = await convex.mutation(api.acquisitions.record, { ...acquisition, signedUpAt: user.createdAt });
    return NextResponse.json({ recorded: result.recorded }, { headers });
  } catch (error) {
    console.error("Acquisition recording failed", error);
    return NextResponse.json({ error: "Unavailable" }, { status: 503, headers });
  }
}
