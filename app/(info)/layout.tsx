import type { ReactNode } from "react";
import Link from "next/link";
import { PollyLogo } from "@/components/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";

/** Full pages for About, Privacy and Support, for direct links. */
export default function InfoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="info-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link href="/" className="brand" aria-label="Polly home"><PollyLogo size={22} /></Link>
        </div>
      </header>
      <main className="info-page info-text">{children}</main>
      <SiteFooter />
    </div>
  );
}
