import Link from "next/link";
import { PollyLogo } from "@/components/Logo";
import { SiteFooter } from "@/components/site/SiteFooter";

export default function Home() {
  return (
    <div className="landing-shell">
      <main className="landing">
        <h1 className="landing-logo"><PollyLogo size={40} /></h1>
        <p className="landing-tagline">Live audience polling for PowerPoint.</p>
        <p className="landing-actions">
          <Link href="/j" className="btn">Join a poll</Link>
          <Link href="/login" className="btn-secondary">Facilitator sign in</Link>
        </p>
      </main>
      <SiteFooter onDark />
    </div>
  );
}
