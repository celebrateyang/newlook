import { GetObjectCommand } from "@aws-sdk/client-s3";
import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { detectLookDirection } from "@/lib/ai/look-direction";
import { ownedConvex } from "@/lib/convex/server";
import { r2Env } from "@/lib/env";
import { createR2Client } from "@/lib/r2/client";
import type { ModelCost } from "../../../../../shared/ai-pricing";
import { api } from "../../../../../convex/_generated/api";

export const runtime = "nodejs";
export const maxDuration = 30;

const headers = { "Cache-Control": "private, no-store" };
const requestSchema = z.object({ key: z.string().min(1).max(500) });

/**
 * Decides, a few seconds after the upload, whether makeup try-on is offered for this photo.
 * The model is called at most once per photo; a failure answers `direction: null` and the full report decides instead.
 */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid origin" }, { status: 403, headers });
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers });
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Invalid request" }, { status: 400, headers });
  const { key } = body.data;
  if (!key.startsWith(`uploads/user_${userId}/original_`)) return NextResponse.json({ error: "This upload does not belong to the signed-in user." }, { status: 403, headers });
  const convex = await ownedConvex().catch(() => null);
  if (!convex) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers });

  const startedAt = Date.now();
  const model = process.env.OPENAI_ANALYSIS_MODEL ?? "gpt-4.1-mini";
  let reserved = false;
  try {
    const reservation = await convex.mutation(api.advisor.reserveDirection, { key });
    if (!reservation.run) return NextResponse.json({ direction: reservation.direction }, { headers });
    reserved = true;
    const object = await createR2Client().send(new GetObjectCommand({ Bucket: r2Env().R2_BUCKET_NAME, Key: key }));
    if (!object.Body) throw new Error("The uploaded image could not be read from R2.");
    const { direction, cost } = await detectLookDirection(await object.Body.transformToByteArray());
    await convex.mutation(api.advisor.recordDirection, { key, direction, model, durationMs: Date.now() - startedAt, cost });
    return NextResponse.json({ direction }, { headers });
  } catch (error) {
    console.error("Look direction check failed", error);
    const cost = error && typeof error === "object" && "cost" in error ? error.cost as ModelCost | undefined : undefined;
    if (reserved) await convex.mutation(api.advisor.recordDirection, { key, model, durationMs: Date.now() - startedAt, cost }).catch(() => undefined);
    return NextResponse.json({ direction: null }, { headers });
  }
}
