import { billingEnabled, listPayments, payLinkUrl, type TenantBilling } from "@/lib/billing";
import { cloverSettings } from "@/lib/clover";
import { describeBilling, money } from "@/lib/billing-rules";
import { ConfirmButton } from "@/components/forms";
import { PaymentTable } from "@/components/billing/PaymentTable";
import { markPaidAction, markRefundedAction, setFreeAction } from "./actions";
import { GiveDaysForm, RecordPaymentForm } from "./forms";

export function BillingMode() {
  const on = billingEnabled();
  const clover = cloverSettings();
  return (
    <p className={`alert ${on && clover && !clover.sandbox ? "alert-ok" : "alert-warn"}`}>
      {!on && "Billing is switched off. Nobody sees the Billing page, gets reminders or is suspended. "}
      {on && !clover && "Billing is on, but Clover isn't set up, so nobody can pay online. "}
      {clover && (clover.sandbox ? "Clover is in test mode: no real money moves." : on ? "Billing is on and Clover is taking real payments." : "Clover is set to take real payments.")}
    </p>
  );
}

export async function BillingPanel({ billing }: { billing: TenantBilling }) {
  const d = describeBilling(billing);
  const rows = await listPayments(billing.id, { all: true });
  const link = !billing.isComplimentary && billingEnabled() ? await payLinkUrl(billing) : null;
  return (
    <section>
      <h2>Billing</h2>
      <BillingMode />
      <p>
        <strong>{d.title}.</strong> {d.detail}
        {billing.billingSuspendedAt && " Suspended for non-payment; giving free days or recording a payment restores access."}
      </p>
      {link && <p className="small">Payment link: <a href={link} className="break">{link}</a></p>}
      <form action={setFreeAction}>
        <input type="hidden" name="tenantId" value={billing.id} />
        <input type="hidden" name="free" value={billing.isComplimentary ? "0" : "1"} />
        <ConfirmButton
          className="btn-secondary"
          message={billing.isComplimentary ? `Stop ${billing.name}'s free account? It will need to pay, starting with a 30-day trial.` : `Make ${billing.name} free? It won't get reminders or be suspended.`}
        >
          {billing.isComplimentary ? "End free account" : "Make free"}
        </ConfirmButton>
      </form>
      {!billing.isComplimentary && (
        <div className="billing-tools">
          <GiveDaysForm tenantId={billing.id} />
          <RecordPaymentForm tenantId={billing.id} />
        </div>
      )}
      <h2>Payments</h2>
      <PaymentTable
        rows={rows}
        showNotes
        actions={(p) => (
          <>
            {p.status === "paid" && (
              <form action={markRefundedAction}>
                <input type="hidden" name="tenantId" value={billing.id} />
                <input type="hidden" name="paymentId" value={p.id} />
                <ConfirmButton
                  className="btn-link small btn-link-danger"
                  message={`Mark payment ${p.id} (${money(p.amountCents)}) as refunded? This takes back the time it bought. It doesn't move money: ${p.method === "clover" ? "refund it in Clover too" : "return the money yourself"}.`}
                >
                  Mark refunded
                </ConfirmButton>
              </form>
            )}
            {p.method === "clover" && ["pending", "expired", "declined"].includes(p.status) && (
              <form action={markPaidAction}>
                <input type="hidden" name="tenantId" value={billing.id} />
                <input type="hidden" name="paymentId" value={p.id} />
                <ConfirmButton className="btn-link small" message={`Mark payment ${p.id} (${money(p.amountCents)}) as received? Do this only if Clover's own records show it was approved.`}>
                  Mark paid
                </ConfirmButton>
              </form>
            )}
          </>
        )}
      />
    </section>
  );
}
