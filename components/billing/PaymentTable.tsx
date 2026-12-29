import type { ReactNode } from "react";
import type { PaymentRow } from "@/lib/billing";
import { longDate, money } from "@/lib/billing-rules";

const STATUS: Record<PaymentRow["status"], string> = { paid: "Paid", pending: "Not confirmed", declined: "Declined", expired: "Not finished", refunded: "Refunded" };
const METHOD: Record<PaymentRow["method"], string> = { clover: "Card", check: "Check", cash: "Cash", other: "Other" };

export function PaymentTable({ rows, actions, showNotes = false }: { rows: PaymentRow[]; actions?: (p: PaymentRow) => ReactNode; showNotes?: boolean }) {
  if (rows.length === 0) return <p className="empty">No payments yet.</p>;
  return (
    <table className="list">
      <thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Covers</th><th>Status</th>{actions && <th></th>}</tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id}>
            <td>{longDate(p.paidAt ?? p.createdAt)}<div className="small muted">No. {p.id}</div></td>
            <td>{p.billingInterval === "annual" ? "Annual" : "Monthly"}</td>
            <td>{money(p.amountCents)}<div className="small muted">{METHOD[p.method]}{showNotes && p.note ? `: ${p.note}` : ""}</div></td>
            <td className="small">{p.periodStart && p.periodEnd ? `${longDate(p.periodStart)} to ${longDate(p.periodEnd)}` : "—"}</td>
            <td>{p.status === "paid" ? <span className="badge badge-ok">Paid</span> : <span className="muted">{STATUS[p.status]}</span>}</td>
            {actions && <td>{actions(p)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
