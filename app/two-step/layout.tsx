import type { ReactNode } from "react";
import { PollyLogo } from "@/components/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";

export default function TwoStepLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-card auth-card-wide">
        <p className="brand"><PollyLogo size={22} /></p>
        {children}
      </div>
      <SiteFooter onDark />
    </div>
  );
}
