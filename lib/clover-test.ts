import "server-only";
import { desc, eq } from "drizzle-orm";
import { cloverTests } from "@/db/schema";
import { cloverSettings, createCheckout } from "@/lib/clover";
import { getDb } from "@/lib/db";
import { serverEnv } from "@/lib/env";
import { appBaseUrl } from "@/lib/urls";

export type CloverTestRow = typeof cloverTests.$inferSelect;

/** What's configured, for the checklist. Says only whether each value is there. */
export function cloverChecklist(): { label: string; ok: boolean; hint: string }[] {
  const env = serverEnv();
  return [
    { label: "Merchant ID and private key", ok: !!cloverSettings(), hint: "Set CLOVER_MERCHANT_ID and CLOVER_PRIVATE_KEY." },
    { label: "Webhook signing secret", ok: !!env.CLOVER_WEBHOOK_SECRET, hint: "Add the webhook address in Clover, then set CLOVER_WEBHOOK_SECRET." },
    { label: "Daily job secret", ok: !!env.CRON_SECRET, hint: "Set CRON_SECRET to any long random value." },
    { label: "Payment link signing", ok: !!env.APP_SECRET, hint: "Set APP_SECRET." },
  ];
}

export async function webhookAddress(): Promise<string> {
  return `${await appBaseUrl()}/api/clover/webhook`;
}

/** Starts a $1 checkout. Works while billing is off and never touches an organization. */
export async function startTestPayment(userId: number): Promise<{ ok: true; href: string } | { ok: false; error: string }> {
  if (!cloverSettings()) return { ok: false, error: "Set the Clover merchant ID and private key first." };
  // Without it, the payment would go through but Polly couldn't confirm it.
  if (!serverEnv().CLOVER_WEBHOOK_SECRET) return { ok: false, error: "Set CLOVER_WEBHOOK_SECRET first, so the payment can be confirmed." };
  const db = getDb();
  const [t] = await db.insert(cloverTests).values({ createdBy: userId }).$returningId();
  try {
    const back = `${await appBaseUrl()}/platform/billing?test=${t.id}`;
    const { href, sessionId } = await createCheckout({ amountCents: 100, itemName: "Polly test payment", returnUrl: (r) => `${back}&result=${r}` });
    await db.update(cloverTests).set({ cloverSessionId: sessionId }).where(eq(cloverTests.id, t.id));
    return { ok: true, href };
  } catch (err) {
    console.error("clover test checkout failed", err);
    await db.delete(cloverTests).where(eq(cloverTests.id, t.id));
    return { ok: false, error: `Clover didn't accept the request: ${err instanceof Error ? err.message.slice(0, 200) : "unknown error"}` };
  }
}

/** Called by the webhook. True when the checkout was a test. An approval is never undone by a later message. */
export async function recordTestResult(sessionId: string, status: unknown, cloverPaymentId: string | null): Promise<boolean> {
  const db = getDb();
  const [t] = await db.select().from(cloverTests).where(eq(cloverTests.cloverSessionId, sessionId)).limit(1);
  if (!t) return false;
  if (t.status !== "approved" && (status === "APPROVED" || status === "DECLINED")) {
    await db
      .update(cloverTests)
      .set({ status: status === "APPROVED" ? "approved" : "declined", confirmedAt: new Date(), cloverPaymentId })
      .where(eq(cloverTests.id, t.id));
  }
  return true;
}

export async function listTests(): Promise<CloverTestRow[]> {
  return getDb().select().from(cloverTests).orderBy(desc(cloverTests.id)).limit(5);
}
