import Link from "next/link";
import { logoutAction } from "@/app/(auth)/actions";
import type { CurrentUser } from "@/lib/auth/session";
import { PollyLogo } from "@/components/Logo";

type NavItem = { href: string; label: string };

export function AppHeader({ user, nav, context }: { user: CurrentUser; nav: NavItem[]; context?: React.ReactNode }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link href={user.isPlatformAdmin ? "/platform" : "/admin"} className="brand" aria-label="Polly home"><PollyLogo size={20} /></Link>
        {context}
        <nav className="app-nav">
          {nav.map((n) => (
            <Link key={n.href} href={n.href}>{n.label}</Link>
          ))}
        </nav>
        <div className="app-user">
          <span className="muted small">{user.name ?? user.email}</span>
          <form action={logoutAction}>
            <button type="submit" className="btn-link">Sign out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
