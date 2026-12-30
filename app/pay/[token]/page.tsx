import type { Metadata } from "next";
import { PollyLogo } from "@/components/Logo";
import { PaymentResult } from "@/components/billing/PaymentResult";
import { PlanForms } from "@/components/billing/PlanForms";
import { billingEnabled, canPay, paymentStatus, tenantFromPayToken } from "@/lib/billing";
import { cloverSettings } from "@/lib/clover";
import { describeBilling } from "@/lib/billing-rules";
import { payByLinkAction } from "./actions";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Pay for Polly", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Public payment page for whoever holds the link. Shows only the organization's name, prices and due date. */
export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ result?: string; payment?: string }> }) {
  const { token } = await params;
  const { result, payment } = await searchParams;
  const tenant = billingEnabled() ? await tenantFromPayToken(token) : null;
  const status = tenant && result ? await paymentStatus(tenant.id, Number(payment)) : null;
  const d = tenant ? describeBilling(tenant) : null;
  return (
    <div className="pay-shell">
      <main className="pay-page">
        <p className="brand"><PollyLogo size={26} /></p>
        {!tenant || !d ? (
          <>
            <h1>Link not found</h1>
            <p className="muted">This payment link doesn&apos;t work any more. Ask the person who sent it for a new one.</p>
          </>
        ) : (
          <>
            <h1>Pay for {tenant.name}</h1>
            {result && <PaymentResult result={result} status={status} />}
            <p><strong>{d.title}.</strong> {d.detail}</p>
            {!canPay(tenant) ? (
              <p className="muted">There&apos;s nothing to pay here. Questions? Write to {SUPPORT_EMAIL}.</p>
            ) : cloverSettings() ? (
              <PlanForms action={payByLinkAction.bind(null, token)} askEmail />
            ) : (
              <p className="empty">Online payment isn&apos;t available yet. Contact {SUPPORT_EMAIL}.</p>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
