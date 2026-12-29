import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * Clover Hosted Checkout: Polly creates a checkout, the customer pays on Clover's page,
 * and Clover confirms with a signed webhook. Card details never reach Polly.
 */

export function cloverSettings(): { base: string; merchantId: string; key: string; sandbox: boolean } | null {
  const env = serverEnv();
  if (!env.CLOVER_MERCHANT_ID || !env.CLOVER_PRIVATE_KEY) return null;
  const sandbox = env.CLOVER_ENV !== "production";
  const base = env.CLOVER_API_URL || (sandbox ? "https://sandbox.dev.clover.com" : "https://api.clover.com");
  return { base: base.replace(/\/$/, ""), merchantId: env.CLOVER_MERCHANT_ID, key: env.CLOVER_PRIVATE_KEY, sandbox };
}

export async function createCheckout(opts: {
  amountCents: number;
  itemName: string;
  email?: string | null;
  returnUrl: (result: "success" | "failure" | "cancel") => string;
}): Promise<{ href: string; sessionId: string }> {
  const c = cloverSettings();
  if (!c) throw new Error("Clover isn't configured.");
  const res = await fetch(`${c.base}/invoicingcheckoutservice/v1/checkouts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${c.key}`,
      "X-Clover-Merchant-Id": c.merchantId,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      customer: opts.email ? { email: opts.email } : {},
      shoppingCart: { lineItems: [{ name: opts.itemName, price: opts.amountCents, unitQty: 1 }] },
      redirectUrls: { success: opts.returnUrl("success"), failure: opts.returnUrl("failure"), cancel: opts.returnUrl("cancel") },
    }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Clover checkout error ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`);
  const data = (await res.json()) as { href?: unknown; checkoutSessionId?: unknown };
  if (typeof data.href !== "string" || typeof data.checkoutSessionId !== "string") throw new Error("Clover returned an unexpected checkout response.");
  const url = new URL(data.href);
  const trusted = (url.protocol === "https:" && /(^|\.)clover\.com$/.test(url.hostname)) || url.origin === new URL(c.base).origin;
  if (!trusted) throw new Error(`Clover returned an unexpected checkout address: ${url.hostname}`);
  return { href: url.href, sessionId: data.checkoutSessionId };
}

/**
 * Checks the Clover-Signature header ("t=<time>,v1=<hex>"), an HMAC-SHA256 of "<time>.<body>".
 * Old signatures are accepted on purpose: a repeated webhook changes nothing (see settlePayment).
 */
export function validSignature(header: string | null, rawBody: string, secret: string): boolean {
  const parts = new Map((header ?? "").split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const t = parts.get("t");
  const v1 = parts.get("v1");
  if (!t || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  return timingSafeEqual(expected, Buffer.from(v1, "hex"));
}
