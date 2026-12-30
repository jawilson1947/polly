import Link from "next/link";
import { getTenantContext, requireUser } from "@/lib/auth/guards";
import { billingEnabled, canPay, getBilling } from "@/lib/billing";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/site";

export default async function SuspendedPage() {
  await requireUser();
  const ctx = await getTenantContext();
  const billing = ctx && billingEnabled() ? await getBilling(ctx.tenant.id) : null;
  if (ctx && billing?.billingSuspendedAt && canPay(billing)) {
    return (
      <>
        <h1>Polly is paused</h1>
        <p className="muted">
          {ctx.tenant.name}&apos;s payment is overdue. Your polls and results are kept, and access comes back as soon as it&apos;s paid.
        </p>
        {ctx.role === "admin" ? (
          <p><Link className="btn" href="/admin/billing">Go to billing</Link></p>
        ) : (
          <p>Ask your organization&apos;s Polly admin to pay from the Billing page.</p>
        )}
      </>
    );
  }
  return (
    <>
      <h1>Account suspended</h1>
      <p className="muted">
        {ctx?.tenant.name ?? "This organization"} is currently suspended. Contact Polly support at {SUPPORT_EMAIL} or {SUPPORT_PHONE} to restore access.
      </p>
    </>
  );
}
