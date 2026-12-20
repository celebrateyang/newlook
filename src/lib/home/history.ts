import "server-only";

import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { auth } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../convex/_generated/api";
import { r2Env } from "@/lib/env";
import { createR2Client } from "@/lib/r2/client";
import type { LookAnalysis } from "@/lib/ai/look-analysis";
import type { AdvisorPreferences } from "../../../shared/advisor";
import type { Presentation } from "../../../shared/look";

export type HomeHistory = {
  sourceUrl: string;
  sourceKey: string;
  sourceMimeType: "image/jpeg" | "image/png" | "image/webp";
  sourceWidth?: number;
  sourceHeight?: number;
  resultUrl?: string;
  generationId?: string;
  styleName?: string;
  styleSlug?: string;
  /** Set when the latest result is a makeup look rather than a hairstyle. */
  makeupLookSlug?: string;
  /** Latest look report saved for this selfie, when one exists. */
  report?: { consultationId: string; analysis: LookAnalysis; preferences: AdvisorPreferences; presentation?: Presentation };
};

export async function getHomeHistory(): Promise<HomeHistory | undefined> {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return undefined;
  const session = await auth();
  if (!session.userId) return undefined;

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) return undefined;
  const token = await session.getToken({ template: "convex" });
  if (!token) return undefined;

  const convex = new ConvexHttpClient(convexUrl);
  convex.setAuth(token);
  const history = await convex.query(api.generations.latestMine, {});
  if (!history?.upload) return undefined;

  const env = r2Env();
  const r2 = createR2Client();
  const sourceUrl = await getSignedUrl(
    r2,
    new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: history.upload.r2Key }),
    { expiresIn: 3600 },
  );
  const resultUrl = history.result
    ? await getSignedUrl(r2, new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: history.result.r2Key }), { expiresIn: 3600 })
    : undefined;
  const report = await convex.query(api.advisor.latestReport, { key: history.upload.r2Key }).catch((error) => {
    console.error("Could not load the latest look report", error);
    return null;
  });

  return {
    sourceUrl,
    sourceKey: history.upload.r2Key,
    sourceMimeType: history.upload.mimeType as HomeHistory["sourceMimeType"],
    sourceWidth: history.upload.width,
    sourceHeight: history.upload.height,
    resultUrl,
    generationId: history.generation?._id,
    styleName: history.subject?.name ?? history.hairstyle?.nameEn,
    styleSlug: history.hairstyle?.slug,
    makeupLookSlug: history.subject?.makeupLookSlug,
    report: report?.analysis.look ? {
      consultationId: report.consultationId,
      analysis: report.analysis as LookAnalysis,
      preferences: report.preferences,
      presentation: report.presentation ?? undefined,
    } : undefined,
  };
}
