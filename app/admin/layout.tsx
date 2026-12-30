import type { ReactNode } from "react";
import { getMemberships, getTenantContext, requireUser } from "@/lib/auth/guards";
import { AppHeader } from "@/components/AppHeader";
import { OrgSwitcher } from "./OrgSwitcher";
import { billingEnabled, canPay, getBilling } from "@/lib/billing";
import { BillingBanner } from "@/components/billing/BillingBanner";
import { SiteFooter } from "@/components/site/SiteFooter";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const ctx = await getTenantContext();
  const memberships = await getMemberships(user.id);
  const nav = [{ href: "/admin", label: "Polls" }];
  if (ctx?.role === "admin") nav.push({ href: "/admin/users", label: "Users" });
  if (ctx) nav.push({ href: "/admin/addin", label: "PowerPoint add-in" });
  // Billing shows only once it's switched on, and only to organization admins.
  const billing = billingEnabled() && ctx?.role === "admin" ? await getBilling(ctx.tenant.id) : null;
  if (billing) nav.push({ href: "/admin/billing", label: "Billing" });
  if (user.isPlatformAdmin) nav.push({ href: "/platform", label: "Platform" });
  return (
    <>
      <AppHeader
        user={user}
        nav={nav}
        context={ctx ? <OrgSwitcher current={ctx.tenant.id} options={memberships} /> : undefined}
      />
      <main className="page">
        {billing && canPay(billing) && <BillingBanner billing={billing} />}
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
