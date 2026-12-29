import Link from "next/link";
import { billingState, describeBilling, dueDate, longDate, type BillingFacts } from "@/lib/billing-rules";

/** Shown to admins on every page in the last week of a trial and while a payment is overdue. */
export function BillingBanner({ billing }: { billing: BillingFacts }) {
  const now = new Date();
  const state = billingState(billing, now);
  const due = dueDate(billing);
  const endingSoon = state === "trial" && due && due.getTime() - now.getTime() < 7 * 86_400_000;
  if (!endingSoon && state !== "grace" && state !== "lapsed") return null;
  const d = describeBilling(billing, now);
  return (
    <p className={`alert banner ${d.tone === "danger" ? "alert-error" : "alert-warn"}`} role="status">
      <span>{endingSoon ? `Your free trial ends ${longDate(due)}.` : d.detail}</span>
      <Link href="/admin/billing">Go to billing</Link>
    </p>
  );
}
