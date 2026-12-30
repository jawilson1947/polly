import Link from "next/link";
import { PollyLogo } from "@/components/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";

export const metadata = { title: "Page not found · Polly" };

export default function NotFound() {
  return (
    <div className="auth-shell">
      <main className="auth-card">
        <p className="brand"><PollyLogo size={22} /></p>
        <h1>Page not found</h1>
        <p className="muted">It may have been deleted, or it belongs to an organization you aren&apos;t signed in to.</p>
        <p><Link href="/" className="btn">Go to the home page</Link></p>
      </main>
      <SiteFooter onDark />
    </div>
  );
}
