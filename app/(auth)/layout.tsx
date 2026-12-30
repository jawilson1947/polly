import type { ReactNode } from "react";
import { PollyLogo } from "@/components/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="brand"><PollyLogo size={22} /></p>
        {children}
      </div>
      <SiteFooter onDark />
    </div>
  );
}
