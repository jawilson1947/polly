import "server-only";
import { and, count, desc, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { billingNotices, payments, sessions, tenantMembers, tenants, users, type paymentMethods } from "@/db/schema";
import { cloverSettings, createCheckout } from "@/lib/clover";
import { sendEmail, billingEmail } from "@/lib/email";
import { serverEnv } from "@/lib/env";
import { appBaseUrl } from "@/lib/urls";
import { parsePayToken, payToken, payTokenMatches } from "@/lib/pay-link";
import {
  addDays,
  billingState,
  currentReminder,
  dueDate,
  longDate,
  money,
  periodFor,
  PRICES,
  suspendDate,
  TRIAL_DAYS,
  type BillingInterval,
} from "@/lib/billing-rules";

export function billingEnabled(): boolean {
  return serverEnv().BILLING_ENABLED === "true";
}

const billingColumns = {
  id: tenants.id,
  name: tenants.name,
  status: tenants.status,
  billingInterval: tenants.billingInterval,
  isComplimentary: tenants.isComplimentary,
  trialEndsAt: tenants.trialEndsAt,
  paidThrough: tenants.paidThrough,
  billingSuspendedAt: tenants.billingSuspendedAt,
  payLinkVersion: tenants.payLinkVersion,
};
export type TenantBilling = Pick<typeof tenants.$inferSelect, keyof typeof billingColumns>;
export type PaymentRow = typeof payments.$inferSelect;

/** Starts the free trial for organizations that don't have one yet, once billing is on. */
async function ensureTrial(tenantId?: number, now = new Date()): Promise<void> {
  if (!billingEnabled()) return;
  await getDb()
    .update(tenants)
    .set({ trialEndsAt: addDays(now, TRIAL_DAYS) })
    .where(
      and(
        tenantId ? eq(tenants.id, tenantId) : undefined,
        eq(tenants.isComplimentary, false),
        isNull(tenants.trialEndsAt),
        isNull(tenants.paidThrough),
      ),
    );
}

export async function getBilling(tenantId: number): Promise<TenantBilling | null> {
  const read = async () => (await getDb().select(billingColumns).from(tenants).where(eq(tenants.id, tenantId)).limit(1))[0] ?? null;
  const t = await read();
  if (t && billingEnabled() && billingState(t) === "not_started") {
    await ensureTrial(tenantId);
    return read();
  }
  return t;
}

export async function listBilling(): Promise<TenantBilling[]> {
  await ensureTrial();
  return getDb().select(billingColumns).from(tenants).orderBy(tenants.name);
}

export async function listPayments(tenantId: number, opts: { all?: boolean } = {}): Promise<PaymentRow[]> {
  return getDb()
    .select()
    .from(payments)
    .where(and(eq(payments.tenantId, tenantId), opts.all ? undefined : inArray(payments.status, ["paid", "refunded"])))
    .orderBy(desc(payments.id))
    .limit(50);
}

/** The newest received payment of every organization. */
export async function lastPayments(): Promise<Map<number, PaymentRow>> {
  const db = getDb();
  const newest = await db.select({ id: sql<number>`MAX(${payments.id})` }).from(payments).where(eq(payments.status, "paid")).groupBy(payments.tenantId);
  if (newest.length === 0) return new Map();
  const rows = await db.select().from(payments).where(inArray(payments.id, newest.map((r) => Number(r.id))));
  return new Map(rows.map((p) => [p.tenantId, p]));
}

/** Payment status for the "thank you" page. */
export async function paymentStatus(tenantId: number, paymentId: number): Promise<PaymentRow["status"] | null> {
  if (!Number.isInteger(paymentId)) return null;
  const [p] = await getDb()
    .select({ status: payments.status })
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.tenantId, tenantId)))
    .limit(1);
  return p?.status ?? null;
}

// ---- Payment link ----

export async function payLinkUrl(t: Pick<TenantBilling, "id" | "payLinkVersion">): Promise<string> {
  return `${await appBaseUrl()}/pay/${payToken(t.id, t.payLinkVersion)}`;
}

export async function tenantFromPayToken(token: string): Promise<TenantBilling | null> {
  const parsed = parsePayToken(token);
  if (!parsed) return null;
  const [t] = await getDb().select({ version: tenants.payLinkVersion }).from(tenants).where(eq(tenants.id, parsed.tenantId)).limit(1);
  // Checked before anything else: a made-up link must not touch the organization.
  if (!t || !payTokenMatches(parsed.signature, parsed.tenantId, t.version)) return null;
  return getBilling(parsed.tenantId);
}

export async function replacePayLink(tenantId: number): Promise<void> {
  await getDb().update(tenants).set({ payLinkVersion: sql`${tenants.payLinkVersion} + 1` }).where(eq(tenants.id, tenantId));
}

/** Free, closed and owner-suspended organizations don't pay online. */
export function canPay(t: TenantBilling): boolean {
  if (t.isComplimentary || t.status === "closed") return false;
  return t.status !== "suspended" || t.billingSuspendedAt !== null;
}

// ---- Checkout ----

const MAX_CHECKOUTS_PER_HOUR = 15;

export type CheckoutResult = { ok: true; href: string } | { ok: false; error: string };

/** Creates a Clover checkout and returns its address. `returnPath` is the page to come back to. */
export async function startCheckout(opts: {
  tenant: TenantBilling;
  interval: BillingInterval;
  returnPath: string;
  userId: number | null;
  email: string | null;
}): Promise<CheckoutResult> {
  const { tenant, interval } = opts;
  if (!billingEnabled() || !cloverSettings()) return { ok: false, error: "Online payment isn't available yet." };
  if (!canPay(tenant)) return { ok: false, error: "This organization doesn't need to pay online." };
  const db = getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(payments)
    .where(and(eq(payments.tenantId, tenant.id), eq(payments.method, "clover"), gt(payments.createdAt, new Date(Date.now() - 3600_000))));
  if (n >= MAX_CHECKOUTS_PER_HOUR) return { ok: false, error: "Too many payment attempts. Try again in an hour." };

  const amountCents = PRICES[interval];
  // Saved first, so the return address can name this payment.
  const [p] = await db
    .insert(payments)
    .values({
      tenantId: tenant.id,
      billingInterval: interval,
      amountCents,
      method: "clover",
      createdBy: opts.userId,
      // Admins always get receipts; this is for someone paying through the link.
      receiptEmail: opts.userId ? null : opts.email,
    })
    .$returningId();
  try {
    const base = await appBaseUrl();
    const { href, sessionId } = await createCheckout({
      amountCents,
      itemName: `Polly ${interval} subscription`,
      email: opts.email,
      returnUrl: (result) => `${base}${opts.returnPath}?result=${result}&payment=${p.id}`,
    });
    await db.update(payments).set({ cloverSessionId: sessionId }).where(eq(payments.id, p.id));
    return { ok: true, href };
  } catch (err) {
    console.error("clover checkout failed", err);
    await db.delete(payments).where(eq(payments.id, p.id));
    return { ok: false, error: "We couldn't reach the payment service. Try again in a few minutes." };
  }
}

// ---- Receiving money ----

/**
 * Marks a payment as received and extends the organization's time, exactly once.
 * Repeated webhooks, or a webhook after the owner marked it paid, change nothing.
 */
export async function settlePayment(paymentId: number, opts: { cloverPaymentId?: string | null } = {}, now = new Date()): Promise<"settled" | "already" | "not_found"> {
  const result = await getDb().transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update").limit(1);
    if (!p) return "not_found" as const;
    if (p.status === "paid" || p.status === "refunded") {
      if (opts.cloverPaymentId && !p.cloverPaymentId) await tx.update(payments).set({ cloverPaymentId: opts.cloverPaymentId }).where(eq(payments.id, p.id));
      return "already" as const;
    }
    const [t] = await tx.select(billingColumns).from(tenants).where(eq(tenants.id, p.tenantId)).for("update").limit(1);
    const period = periodFor(t, p.billingInterval, now);
    await tx
      .update(payments)
      .set({ status: "paid", paidAt: now, periodStart: period.start, periodEnd: period.end, cloverPaymentId: opts.cloverPaymentId ?? p.cloverPaymentId })
      .where(eq(payments.id, p.id));
    await tx
      .update(tenants)
      .set({ paidThrough: period.end, billingInterval: p.billingInterval, ...liftBilling(t) })
      .where(eq(tenants.id, t.id));
    return { payment: { ...p, periodStart: period.start, periodEnd: period.end }, tenantName: t.name };
  });
  if (typeof result === "string") return result;
  await sendReceipt(result.payment, result.tenantName);
  return "settled";
}

/** Status changes that end a billing problem. The platform owner's own suspension stays. */
function liftBilling(t: Pick<TenantBilling, "status" | "billingSuspendedAt">) {
  const billingProblem = t.status === "past_due" || (t.status === "suspended" && t.billingSuspendedAt !== null);
  return { billingSuspendedAt: null, ...(billingProblem ? { status: "active" as const } : {}) };
}

export async function findByCloverSession(sessionId: string): Promise<PaymentRow | null> {
  const [p] = await getDb().select().from(payments).where(eq(payments.cloverSessionId, sessionId)).limit(1);
  return p ?? null;
}

export async function markDeclined(paymentId: number): Promise<void> {
  await getDb().update(payments).set({ status: "declined" }).where(and(eq(payments.id, paymentId), eq(payments.status, "pending")));
}

// ---- Platform owner ----

export async function recordPayment(opts: {
  tenantId: number;
  interval: BillingInterval;
  method: (typeof paymentMethods)[number];
  amountCents: number;
  note: string | null;
  userId: number;
}): Promise<void> {
  const [p] = await getDb()
    .insert(payments)
    .values({ tenantId: opts.tenantId, billingInterval: opts.interval, amountCents: opts.amountCents, method: opts.method, note: opts.note, createdBy: opts.userId })
    .$returningId();
  await settlePayment(p.id);
}

/** Notes a refund made in Clover and takes back the time it bought. */
export async function markRefunded(paymentId: number, now = new Date()): Promise<void> {
  await getDb().transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update").limit(1);
    if (!p || p.status !== "paid") return;
    await tx.update(payments).set({ status: "refunded", refundedAt: now }).where(eq(payments.id, p.id));
    const [rest] = await tx
      .select({ end: payments.periodEnd })
      .from(payments)
      .where(and(eq(payments.tenantId, p.tenantId), eq(payments.status, "paid")))
      .orderBy(desc(payments.periodEnd))
      .limit(1);
    await tx.update(tenants).set({ paidThrough: rest?.end ?? null }).where(eq(tenants.id, p.tenantId));
  });
}

/** Gives free days, added to the due date (or to today, if that has passed). */
export async function giveDays(tenantId: number, days: number, now = new Date()): Promise<void> {
  const t = await getBilling(tenantId);
  if (!t) return;
  const due = dueDate(t);
  const from = due && due > now ? due : now;
  await getDb().update(tenants).set({ trialEndsAt: addDays(from, days), ...liftBilling(t) }).where(eq(tenants.id, tenantId));
}

export async function setComplimentary(tenantId: number, free: boolean, now = new Date()): Promise<void> {
  const t = await getBilling(tenantId);
  if (!t) return;
  const due = dueDate(t);
  // Turning "free" off never leaves an organization overdue on the spot.
  const restart = !free && due && due < now ? { trialEndsAt: addDays(now, TRIAL_DAYS) } : {};
  await getDb()
    .update(tenants)
    .set({ isComplimentary: free, ...(free ? liftBilling(t) : {}), ...restart })
    .where(eq(tenants.id, tenantId));
}

// ---- Emails ----

async function adminEmails(tenantId: number): Promise<string[]> {
  const rows = await getDb()
    .select({ email: users.email })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.role, "admin")));
  return rows.map((r) => r.email);
}

async function sendReceipt(p: PaymentRow, orgName: string): Promise<void> {
  const to = new Set([...(await adminEmails(p.tenantId)), ...(p.receiptEmail ? [p.receiptEmail] : [])]);
  const base = await appBaseUrl();
  for (const email of to) {
    await sendEmail(
      billingEmail({
        to: email,
        subject: `Receipt: ${money(p.amountCents)} for Polly`,
        heading: "Payment received",
        lines: [
          `Thank you! We received ${money(p.amountCents)} for ${orgName}'s ${p.billingInterval} Polly subscription.`,
          `It covers ${longDate(p.periodStart!)} to ${longDate(p.periodEnd!)}. It doesn't renew automatically; we'll email a reminder before the next payment is due.`,
          `Receipt number: ${p.id}`,
        ],
        buttonText: "Open Polly",
        link: `${base}/admin`,
      }),
    ).catch((err) => console.error("receipt email failed", err));
  }
}

function reminderText(t: TenantBilling, now: Date): { subject: string; heading: string; lines: string[] } {
  const due = dueDate(t)!;
  const price = t.billingInterval ? `${money(PRICES[t.billingInterval])} a ${t.billingInterval === "annual" ? "year" : "month"}` : `${money(PRICES.annual)} a year or ${money(PRICES.monthly)} a month`;
  const forward = "You can forward this email to whoever pays your bills. They don't need a Polly account.";
  if (now < due) {
    const trial = !t.paidThrough;
    return {
      subject: trial ? `Your Polly trial ends ${longDate(due)}` : `Polly payment due ${longDate(due)}`,
      heading: trial ? "Your free trial is ending" : "Your next Polly payment",
      lines: [
        trial ? `${t.name}'s free trial of Polly ends on ${longDate(due)}. To keep using it, choose a plan: ${price}.` : `${t.name}'s Polly subscription is paid through ${longDate(due)}. The next payment is ${price}.`,
        "Paying early doesn't lose any days: the new period starts when the current one ends.",
        forward,
      ],
    };
  }
  return {
    subject: `Polly payment overdue for ${t.name}`,
    heading: "Payment is overdue",
    lines: [
      `${t.name}'s Polly payment was due on ${longDate(due)} (${price}).`,
      `Polly keeps working until ${longDate(suspendDate(due))}. After that, access stops until it's paid. Your polls and results are kept.`,
      forward,
    ],
  };
}

/** Sends a message to every admin once per due date. A failed send is tried again the next day. */
async function notifyOnce(t: TenantBilling, kind: string, text: { subject: string; heading: string; lines: string[] }): Promise<boolean> {
  const db = getDb();
  const dueAt = dueDate(t)!;
  const link = await payLinkUrl(t);
  const [res] = await db.insert(billingNotices).ignore().values({ tenantId: t.id, kind, dueAt });
  if (res.affectedRows === 0) return false;
  let sent = 0;
  for (const to of await adminEmails(t.id)) {
    try {
      await sendEmail(billingEmail({ to, ...text, buttonText: "Pay for Polly", link }));
      sent++;
    } catch (err) {
      console.error(`billing notice ${kind} for tenant ${t.id} failed`, err);
    }
  }
  if (sent === 0) {
    await db.delete(billingNotices).where(and(eq(billingNotices.tenantId, t.id), eq(billingNotices.kind, kind), eq(billingNotices.dueAt, dueAt)));
  }
  return sent > 0;
}

// ---- Daily job ----

/** True when the organization ran something in the last few hours; it isn't suspended mid-event. */
async function inUse(tenantId: number, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - 6 * 3600_000);
  const [s] = await getDb()
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.tenantId, tenantId), ne(sessions.status, "ended"), or(gt(sessions.createdAt, since), gt(sessions.questionOpenedAt, since))))
    .limit(1);
  return !!s;
}

export type DailyResult = { enabled: boolean; checked: number; reminders: number; suspended: number; errors: number };

export async function runDailyBilling(now = new Date()): Promise<DailyResult> {
  const out: DailyResult = { enabled: billingEnabled(), checked: 0, reminders: 0, suspended: 0, errors: 0 };
  if (!out.enabled) return out;
  const db = getDb();
  await ensureTrial(undefined, now);
  // Checkouts nobody finished. A late confirmation from Clover still counts.
  await db.update(payments).set({ status: "expired" }).where(and(eq(payments.status, "pending"), lt(payments.createdAt, addDays(now, -1))));

  const rows = await db.select(billingColumns).from(tenants).where(and(eq(tenants.isComplimentary, false), inArray(tenants.status, ["active", "past_due"])));
  for (const t of rows) {
    out.checked++;
    try {
      const state = billingState(t, now);
      if (state === "lapsed") {
        if (await inUse(t.id, now)) continue;
        // The conditions repeat what was read, in case a payment arrived meanwhile.
        const [res] = await db
          .update(tenants)
          .set({ status: "suspended", billingSuspendedAt: now })
          .where(
            and(
              eq(tenants.id, t.id),
              inArray(tenants.status, ["active", "past_due"]),
              eq(tenants.isComplimentary, false),
              or(isNull(tenants.paidThrough), lt(tenants.paidThrough, addDays(now, -1))),
              or(isNull(tenants.trialEndsAt), lt(tenants.trialEndsAt, addDays(now, -1))),
            ),
          );
        if (res.affectedRows === 0) continue;
        out.suspended++;
        await notifyOnce(t, "suspended", {
          subject: `Polly is paused for ${t.name}`,
          heading: "Your Polly account is paused",
          lines: [`We didn't receive the payment that was due on ${longDate(dueDate(t)!)}, so ${t.name} can't use Polly for now.`, "Your polls and results are kept. Access comes back as soon as you pay."],
        });
        continue;
      }
      const status = state === "grace" ? "past_due" : "active";
      if (t.status !== status) await db.update(tenants).set({ status }).where(and(eq(tenants.id, t.id), eq(tenants.status, t.status)));
      const r = currentReminder(t, t.billingInterval, now);
      if (r && (await notifyOnce(t, r.kind, reminderText(t, now)))) out.reminders++;
    } catch (err) {
      out.errors++;
      console.error(`daily billing failed for tenant ${t.id}`, err);
    }
  }
  return out;
}
