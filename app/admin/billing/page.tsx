import { redirect } from "next/navigation";
import { requireBillingAdmin } from "@/lib/auth/guards";
import { billingEnabled, canPay, getBilling, listPayments, paymentStatus, payLinkUrl } from "@/lib/billing";
import { cloverSettings } from "@/lib/clover";
import { describeBilling } from "@/lib/billing-rules";
import { PlanForms } from "@/components/billing/PlanForms";
import { PaymentResult } from "@/components/billing/PaymentResult";
import { PaymentTable } from "@/components/billing/PaymentTable";
import { ConfirmButton } from "@/components/forms";
import { CopyBox } from "../addin/CopyBox";
import { payAction, replacePayLinkAction } from "./actions";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { title: "Billing · Polly" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ result?: string; payment?: string }> }) {
  const ctx = await requireBillingAdmin();
  if (!billingEnabled()) redirect("/admin");
  const billing = await getBilling(ctx.tenant.id);
  if (!billing) redirect("/admin");
  // Suspended by the platform owner, not for billing: paying wouldn't restore access.
  if (billing.status === "suspended" && !billing.billingSuspendedAt) redirect("/admin/suspended");
  const { result, payment } = await searchParams;
  const status = result ? await paymentStatus(ctx.tenant.id, Number(payment)) : null;
  const payable = canPay(billing);
  const d = describeBilling(billing);

  return (
    <>
      <h1>Billing</h1>
      <div className="stack">
        {result && <PaymentResult result={result} status={status} />}
        <section className="card addin-section">
          <h2>{d.title}</h2>
          <p>{d.detail}</p>
        </section>
        {payable && (
          <>
            <h2>Pay for {ctx.tenant.name}</h2>
            <p className="small muted">Paying early doesn&apos;t lose any days: the new period starts when the current one ends.</p>
            {cloverSettings() ? <PlanForms action={payAction} /> : <p className="empty">Online payment isn&apos;t available yet. Contact {SUPPORT_EMAIL}.</p>}
            <section className="card addin-section">
              <h2>Does someone else pay the bills?</h2>
              <p>Send them this link. They can pay without a Polly account, and see only your organization&apos;s name, plan prices and due date.</p>
              <CopyBox text={await payLinkUrl(billing)} label="Payment link" />
              <form action={replacePayLinkAction}>
                <ConfirmButton className="btn-link small" message="Replace the payment link? The old link stops working right away, including in emails already sent.">Replace link</ConfirmButton>
              </form>
            </section>
          </>
        )}
        <h2>Payments</h2>
        <PaymentTable rows={await listPayments(ctx.tenant.id)} />
      </div>
    </>
  );
}
