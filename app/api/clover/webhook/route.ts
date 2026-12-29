import { NextResponse } from "next/server";
import { findByCloverSession, markDeclined, settlePayment } from "@/lib/billing";
import { validSignature } from "@/lib/clover";
import { recordTestResult } from "@/lib/clover-test";
import { serverEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Clover's signed confirmation. This, not the customer's return to Polly, is what marks a payment as received. */
export async function POST(req: Request) {
  const { CLOVER_WEBHOOK_SECRET: secret, CLOVER_MERCHANT_ID: merchantId } = serverEnv();
  if (!secret || !merchantId) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const raw = await req.text();
  const signature = req.headers.get("clover-signature");
  if (!validSignature(signature, raw, secret)) {
    // Enough to tell a missing header from a wrong secret, without logging either.
    console.warn("clover webhook: bad signature", { header: signature ? signature.replace(/=[^,]*/g, "=…").slice(0, 60) : "missing", bytes: raw.length });
    return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  }

  let event: { status?: unknown; type?: unknown; id?: unknown; merchantId?: unknown; data?: unknown };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (typeof event !== "object" || event === null) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  if (event.merchantId !== merchantId) {
    console.warn("clover webhook: different merchant");
    return NextResponse.json({ error: "Wrong merchant" }, { status: 400 });
  }

  const payment = event.type === "PAYMENT" && typeof event.data === "string" ? await findByCloverSession(event.data) : null;
  if (!payment) {
    if (event.type === "PAYMENT" && typeof event.data === "string") {
      const test = await recordTestResult(event.data, event.status, typeof event.id === "string" ? event.id : null);
      if (test) return NextResponse.json({ ok: true, test: true });
    }
    // Not one of Polly's: accept it, so Clover doesn't keep retrying.
    console.warn("clover webhook ignored", { type: event.type, status: event.status, fields: Object.keys(event).slice(0, 20) });
    return NextResponse.json({ ok: true, ignored: true });
  }
  if (event.status === "APPROVED") await settlePayment(payment.id, { cloverPaymentId: typeof event.id === "string" ? event.id : null });
  else if (event.status === "DECLINED") await markDeclined(payment.id);
  else console.warn("clover webhook: unknown status", event.status);
  return NextResponse.json({ ok: true });
}
