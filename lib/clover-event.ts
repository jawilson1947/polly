/** The parts of a Clover Hosted Checkout webhook that Polly uses. */
export type CloverEvent = { type: string | null; status: string | null; merchantId: string | null; paymentId: string | null; checkoutSessionId: string | null };

const text = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Reads a webhook body; null when it isn't a JSON object. */
export function parseCloverEvent(raw: string): CloverEvent | null {
  let e: Record<string, unknown>;
  try {
    e = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof e !== "object" || e === null || Array.isArray(e)) return null;
  return {
    type: text(e.type),
    status: text(e.status),
    merchantId: text(e.merchantId),
    paymentId: text(e.id),
    // Live webhooks (seen 2026-12-29) use checkoutSessionId; "data" is accepted as an older form.
    checkoutSessionId: text(e.checkoutSessionId) ?? text(e.data),
  };
}
