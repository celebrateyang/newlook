import { quotaErrorResponse } from "@/lib/generations/quota";
import type { ModelCost } from "../../../../../shared/ai-pricing";
import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { NextResponse } from "next/server";
import { z } from "zod";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { OpenAIImageEditProvider } from "@/lib/ai/providers/openai";
import { buildMakeupTryOnPrompt, MAKEUP_TRY_ON_PROMPT_VERSION } from "@/lib/ai/prompts/makeup-try-on";
import { imageGenerationEnv } from "@/lib/env";
import { makeupLook } from "../../../../../shared/look";
import { createR2Client } from "@/lib/r2/client";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Applies a makeup look on top of one of the user's finished hairstyle results (the "hairstyle + makeup" tile). */
const requestSchema = z.object({ hairGenerationId: z.string().min(1).max(100), lookSlug: z.string().min(1).max(80), consultationId: z.string().min(1).max(100).optional() });

export async function POST(request: Request) {
  const startedAt = Date.now();
  let generationId: Id<"generations"> | undefined;
  let convex: ConvexHttpClient | undefined;
  let refreshConvexAuth: (() => Promise<void>) | undefined;
  // What the provider call cost, kept so a failure after a billed call still records it.
  let imageCost: ModelCost | undefined;
  try {
    const session = await auth();
    if (!session.userId) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    const body = requestSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid generation request" }, { status: 400 });
    const look = makeupLook(body.data.lookSlug);
    if (!look) return NextResponse.json({ error: "Unsupported makeup look" }, { status: 400 });

    const env = imageGenerationEnv();
    const token = await session.getToken({ template: "convex" });
    if (!token) throw new Error("Could not create a Convex authentication token");
    convex = new ConvexHttpClient(env.NEXT_PUBLIC_CONVEX_URL);
    convex.setAuth(token);
    refreshConvexAuth = async () => {
      const refreshedToken = await session.getToken({ template: "convex" });
      if (!refreshedToken) throw new Error("Could not refresh the Convex authentication token");
      convex?.setAuth(refreshedToken);
    };
    const started = await convex.mutation(api.generations.startCombo, {
      hairGenerationId: body.data.hairGenerationId as Id<"generations">, lookSlug: look.slug, provider: "openai", model: env.OPENAI_IMAGE_MODEL,
      promptVersion: MAKEUP_TRY_ON_PROMPT_VERSION,
      advisorSessionId: body.data.consultationId as Id<"advisorSessions"> | undefined,
    });
    generationId = started.generationId;
    // The source is the stored hairstyle result chosen by Convex after its ownership checks, never a key from the browser.
    if (!started.sourceKey.startsWith(`generations/user_${session.userId}/gen_`)) throw new Error("Hairstyle result ownership check failed");

    const r2 = createR2Client();
    const source = await r2.send(new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: started.sourceKey }));
    if (!source.Body || !source.ContentType || !["image/jpeg", "image/png", "image/webp"].includes(source.ContentType)) throw new Error("Source image is unavailable or unsupported");
    const bytes = await source.Body.transformToByteArray();
    const sourceExtension = source.ContentType === "image/jpeg" ? "jpg" : source.ContentType === "image/png" ? "png" : "webp";
    const provider = new OpenAIImageEditProvider(env.OPENAI_API_KEY, env.OPENAI_IMAGE_MODEL);
    const generated = await provider.generate({
      task: "makeup_try_on", sourceImage: { bytes, mimeType: source.ContentType as "image/jpeg" | "image/png" | "image/webp", filename: `hairstyle.${sourceExtension}` },
      prompt: buildMakeupTryOnPrompt(look.slug), count: 1,
    });
    const results = generated.images;
    imageCost = generated.cost;

    const keys: string[] = [];
    for (const result of results) {
      const key = `generations/user_${session.userId}/gen_${generationId}_${randomUUID()}.webp`;
      await refreshConvexAuth();
      await convex.mutation(api.privacy.registerObject, { key });
      await r2.send(new PutObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key, Body: result.bytes, ContentType: result.mimeType }));
      keys.push(key);
    }
    await refreshConvexAuth();
    await convex.mutation(api.generations.complete, { cost: imageCost, generationId, r2Keys: keys, view: "front", durationMs: Date.now() - startedAt, providerRequestId: results[0]?.providerRequestId, taskType: "combo_try_on" });
    const urls = await Promise.all(keys.map((key) => getSignedUrl(r2, new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }), { expiresIn: 3600 })));
    return NextResponse.json({ generationId, lookSlug: look.slug, baseGenerationId: body.data.hairGenerationId, results: urls.map((url, index) => ({ url, key: keys[index] })) });
  } catch (error) {
    const quotaResponse = quotaErrorResponse(error);
    if (quotaResponse) return quotaResponse;
    console.error("Combination generation failed", error);
    if (convex && generationId) {
      await refreshConvexAuth?.().catch((refreshError) => console.error("Could not refresh Convex authentication", refreshError));
      await convex.mutation(api.generations.fail, { cost: imageCost, generationId, durationMs: Date.now() - startedAt, errorCode: "generation_failed", taskType: "combo_try_on" }).catch((failure) => console.error("Could not record generation failure", failure));
    }
    const message = error instanceof Error ? error.message : "Generation failed";
    return NextResponse.json({ error: process.env.NODE_ENV === "development" ? message : "Could not combine these looks. Please try again." }, { status: 500 });
  }
}
