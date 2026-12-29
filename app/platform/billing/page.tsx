import Link from "next/link";
import { lastPayments, listBilling } from "@/lib/billing";
import { billingState, describeBilling, dueDate, longDate, money } from "@/lib/billing-rules";
import { StatusBadge } from "@/components/StatusBadge";
import { BillingMode } from "./BillingPanel";
import { CloverTest } from "./CloverTest";

export const metadata = { title: "Billing · Polly" };

export default async function PlatformBilling({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  const { test } = await searchParams;
  const rows = await listBilling();
  const last = await lastPayments();
  return (
    <>
      <h1>Billing</h1>
      <BillingMode />
      <table className="list">
        <thead><tr><th>Organization</th><th>Billing</th><th>Due</th><th>Last payment</th><th>Access</th></tr></thead>
        <tbody>
          {rows.map((t) => {
            const p = last.get(t.id);
            const due = dueDate(t);
            const state = billingState(t);
            return (
              <tr key={t.id}>
                <td><Link href={`/platform/tenants/${t.id}`}>{t.name}</Link></td>
                <td>{state === "not_started" ? "Not started" : describeBilling(t).title}</td>
                <td className="small">{state !== "free" && due ? longDate(due) : "—"}</td>
                <td className="small">{p ? `${money(p.amountCents)} on ${longDate(p.paidAt!)}` : "—"}</td>
                <td><StatusBadge status={t.status} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <CloverTest returnedFrom={Number(test) || null} />
    </>
  );
}
