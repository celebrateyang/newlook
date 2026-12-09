import { ConvexError } from "convex/values";
import { NextResponse } from "next/server";

function errorCode(error: unknown) {
  return error instanceof ConvexError && error.data && typeof error.data === "object" && "code" in error.data ? { code: String(error.data.code), resetAt: Number("resetAt" in error.data ? error.data.resetAt : 0) } : null;
}

function retryAfter(resetAt: number) {
  return String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)));
}

export function quotaErrorResponse(error: unknown) {
  const data = errorCode(error);
  if (data?.code === "NO_GENERATION_CREDITS") {
    return NextResponse.json({ code: "NO_GENERATION_CREDITS", error: "You're out of generations. Your free daily generation returns after midnight Beijing time (UTC+8), or you can buy a credit pack.", resetAt: data.resetAt }, { status: 402, headers: { "Retry-After": retryAfter(data.resetAt) } });
  }
  if (data?.code === "DAILY_ANALYSIS_LIMIT") {
    return NextResponse.json({ code: "DAILY_ANALYSIS_LIMIT", error: "You've used today's 3 hair analyses. Try again after midnight Beijing time (UTC+8).", resetAt: data.resetAt }, { status: 429, headers: { "Retry-After": retryAfter(data.resetAt) } });
  }
  return null;
}
