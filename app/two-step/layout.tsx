import type { ReactNode } from "react";

export default function TwoStepLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-card auth-card-wide">
        <p className="brand">Polly</p>
        {children}
      </div>
    </div>
  );
}
