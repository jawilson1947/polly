import type { ReactNode } from "react";
import { PollyLogo } from "@/components/Logo";

export default function TwoStepLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-card auth-card-wide">
        <p className="brand"><PollyLogo size={22} /></p>
        {children}
      </div>
    </div>
  );
}
