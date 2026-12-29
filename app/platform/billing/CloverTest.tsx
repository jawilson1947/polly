import { cloverChecklist, listTests, webhookAddress } from "@/lib/clover-test";
import { cloverSettings } from "@/lib/clover";
import { TestPaymentForm, WaitForClover } from "./TestPayment";

const when = (d: Date) => d.toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "medium" });

/** Setup checklist and $1 test payment, so the real connection can be proved before billing is switched on. */
export async function CloverTest({ returnedFrom }: { returnedFrom: number | null }) {
  const checks = cloverChecklist();
  const tests = await listTests();
  const current = tests.find((t) => t.id === returnedFrom);
  const real = cloverSettings()?.sandbox === false;
  return (
    <section>
      <h2>Test Clover</h2>
      <div className="card stack">
        <ul className="checklist">
          {checks.map((c) => (
            <li key={c.label}>
              <strong>{c.ok ? "✓" : "✗"}</strong> {c.label}
              {!c.ok && <span className="muted">. {c.hint}</span>}
            </li>
          ))}
        </ul>
        <p className="small muted">Webhook address for Clover&apos;s Hosted Checkout settings: <code className="break">{await webhookAddress()}</code></p>
        {current?.status === "pending" && <WaitForClover />}
        {current?.status === "approved" && <p className="alert alert-ok" role="status">It works: Clover&apos;s signed confirmation arrived. Now refund the $1 in Clover.</p>}
        {current?.status === "declined" && <p className="alert alert-error" role="alert">Clover declined the card, but its confirmation arrived, so the connection works.</p>}
        <TestPaymentForm real={real} />
        {tests.length > 0 && (
          <table className="list">
            <thead><tr><th>Started</th><th>Result</th><th>Confirmation arrived</th></tr></thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.id}>
                  <td className="small">{when(t.createdAt)}</td>
                  <td>{t.status === "approved" ? <span className="badge badge-ok">Paid</span> : <span className="muted">{t.status === "declined" ? "Declined" : "Not confirmed"}</span>}</td>
                  <td className="small">{t.confirmedAt ? when(t.confirmedAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
