import type { ReactNode } from "react";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { AppHeader } from "@/components/AppHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

export const dynamic = "force-dynamic";

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const user = await requirePlatformAdmin();
  return (
    <>
      <AppHeader
        user={user}
        nav={[
          { href: "/platform", label: "Organizations" },
          { href: "/platform/billing", label: "Billing" },
          { href: "/platform/admins", label: "Platform admins" },
          { href: "/admin", label: "Organization view" },
        ]}
      />
      <main className="page">{children}</main>
      <SiteFooter />
    </>
  );
}
