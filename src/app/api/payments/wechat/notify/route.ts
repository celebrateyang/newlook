import { NextResponse } from "next/server";
import { fulfillPaidTransaction } from "@/lib/payments/fulfill";
import { decryptNotification, isWechatPayConfigured, successfulTransaction, verifyNotification } from "@/lib/payments/wechatpay";

export const runtime = "nodejs";

const fail = (message: string, status = 500) => NextResponse.json({ code: "FAIL", message }, { status });

export async function POST(request: Request) {
  if (!isWechatPayConfigured()) return fail("not configured");
  const body = await request.text();
  const valid = await verifyNotification({
    serial: request.headers.get("wechatpay-serial"), signature: request.headers.get("wechatpay-signature"),
    timestamp: request.headers.get("wechatpay-timestamp"), nonce: request.headers.get("wechatpay-nonce"), body,
  });
  if (valid === null) return fail("certificate unavailable");
  if (!valid) return fail("invalid signature", 401);
  try {
    const result = successfulTransaction(decryptNotification(JSON.parse(body)));
    if (!result.ok) {
      if (result.reason === "not_paid") return NextResponse.json({ code: "SUCCESS", message: "ignored" });
      console.error("WeChat Pay notification rejected", result.reason);
      return fail(result.reason);
    }
    const { ok: omitted, ...paid } = result; void omitted;
    const outcome = await fulfillPaidTransaction(paid);
    if (!outcome.ok) {
      console.error("WeChat Pay fulfillment failed", outcome.code, paid.outTradeNo);
      // An amount mismatch is recorded on the order for manual review; retrying will not change it.
      if (outcome.code !== "AMOUNT_MISMATCH") return fail(outcome.code);
    }
    return NextResponse.json({ code: "SUCCESS", message: "OK" });
  } catch (error) {
    console.error("WeChat Pay notification failed", error);
    return fail("server error");
  }
}
