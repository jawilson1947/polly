/** Billing prices, dates and wording. No server imports, so pages and tests can share it. */

export type BillingInterval = "monthly" | "annual";

export const PRICES: Record<BillingInterval, number> = { monthly: 1995, annual: 19900 };
export const TRIAL_DAYS = 30;
export const GRACE_DAYS = 14;
const DAY = 86_400_000;

/** Annual first, as shown to customers. */
export const PLANS: { id: BillingInterval; label: string; per: string }[] = [
  { id: "annual", label: "Annual", per: "year" },
  { id: "monthly", label: "Monthly", per: "month" },
];

export function isInterval(v: unknown): v is BillingInterval {
  return v === "monthly" || v === "annual";
}

export function money(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** "January 28, 2027", in US Central time. */
export function longDate(d: Date): string {
  return d.toLocaleDateString("en-US", { timeZone: "America/Chicago", year: "numeric", month: "long", day: "numeric" });
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY);
}

/** One month or year later; the 31st becomes the last day of a shorter month. */
export function addInterval(d: Date, interval: BillingInterval): Date {
  const r = new Date(d);
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + (interval === "annual" ? 12 : 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

export type BillingFacts = { isComplimentary: boolean; trialEndsAt: Date | null; paidThrough: Date | null };
export type BillingState = "free" | "not_started" | "trial" | "paid" | "grace" | "lapsed";

/** When the next payment is due: the later of the trial's end and the paid-through date. */
export function dueDate(b: BillingFacts): Date | null {
  if (!b.trialEndsAt || !b.paidThrough) return b.paidThrough ?? b.trialEndsAt;
  return b.paidThrough > b.trialEndsAt ? b.paidThrough : b.trialEndsAt;
}

export function suspendDate(due: Date): Date {
  return addDays(due, GRACE_DAYS);
}

export function billingState(b: BillingFacts, now = new Date()): BillingState {
  if (b.isComplimentary) return "free";
  const due = dueDate(b);
  if (!due) return "not_started";
  if (now < due) return b.paidThrough ? "paid" : "trial";
  return now < suspendDate(due) ? "grace" : "lapsed";
}

/**
 * The time a payment buys. Paid early or during the grace period, it runs from the due
 * date, so nobody loses or gains days. After that, it starts on the day of payment.
 */
export function periodFor(b: BillingFacts, interval: BillingInterval, now = new Date()): { start: Date; end: Date } {
  const due = dueDate(b);
  const start = due && now < suspendDate(due) ? due : now;
  return { start, end: addInterval(start, interval) };
}

/** Days from the due date on which to email a reminder. */
function reminderDays(state: BillingState, interval: BillingInterval | null): number[] {
  const before = state === "trial" ? [-7, -1] : interval === "annual" ? [-30, -7, -1] : [-5, -1];
  return [...before, 0, 3, 7, 13];
}

/** The reminder that applies now, or null. Only the latest one, so a missed day never sends two. */
export function currentReminder(b: BillingFacts, interval: BillingInterval | null, now = new Date()): { kind: string; day: number } | null {
  const due = dueDate(b);
  const state = billingState(b, now);
  if (!due || !["trial", "paid", "grace"].includes(state)) return null;
  // A trial that has just ended keeps its own schedule.
  const schedule = reminderDays(b.paidThrough ? "paid" : "trial", interval);
  const day = schedule.filter((d) => now >= addDays(due, d)).pop();
  return day === undefined ? null : { kind: `day${day}`, day };
}

export function describeBilling(b: BillingFacts, now = new Date()): { title: string; detail: string; tone: "ok" | "warn" | "danger" } {
  const due = dueDate(b);
  const state = billingState(b, now);
  if (state === "free") return { title: "Free account", detail: "No payment is needed.", tone: "ok" };
  if (!due || state === "not_started") return { title: "Free trial", detail: `Your ${TRIAL_DAYS}-day free trial is starting.`, tone: "ok" };
  if (state === "trial") return { title: "Free trial", detail: `Your trial runs until ${longDate(due)}.`, tone: "ok" };
  if (state === "paid") return { title: "Active", detail: `Next payment is due ${longDate(due)}.`, tone: "ok" };
  if (state === "grace")
    return { title: "Payment due", detail: `Payment was due ${longDate(due)}. Without it, access stops on ${longDate(suspendDate(due))}. Your polls and results are kept.`, tone: "warn" };
  return { title: "Payment overdue", detail: `Payment was due ${longDate(due)}. Pay to restore access. Your polls and results are kept.`, tone: "danger" };
}
