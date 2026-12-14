import type { ReactNode } from "react";
import { getMemberships, getTenantContext, requireUser } from "@/lib/auth/guards";
import { AppHeader } from "@/components/AppHeader";
import { OrgSwitcher } from "./OrgSwitcher";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const ctx = await getTenantContext();
  const memberships = await getMemberships(user.id);
  const nav = [{ href: "/admin", label: "Polls" }];
  if (ctx?.role === "admin") {
    nav.push({ href: "/admin/users", label: "Users" });
    nav.push({ href: "/admin/addin", label: "PowerPoint add-in" });
  }
  if (user.isPlatformAdmin) nav.push({ href: "/platform", label: "Platform" });
  return (
    <>
      <AppHeader
        user={user}
        nav={nav}
        context={ctx ? <OrgSwitcher current={ctx.tenant.id} options={memberships} /> : undefined}
      />
      <main className="page">{children}</main>
    </>
  );
}
