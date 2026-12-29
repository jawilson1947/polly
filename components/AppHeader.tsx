import Link from "next/link";
import { logoutAction } from "@/app/(auth)/actions";
import type { CurrentUser } from "@/lib/auth/session";
import { PollyLogo } from "@/components/Logo";
import { NavLinks } from "@/components/NavLinks";

type NavItem = { href: string; label: string };

export function AppHeader({ user, nav, context }: { user: CurrentUser; nav: NavItem[]; context?: React.ReactNode }) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <Link href={user.isPlatformAdmin ? "/platform" : "/admin"} className="brand" aria-label="Polly home"><PollyLogo size={20} /></Link>
        {context}
        <NavLinks items={nav} />
        <div className="app-user">
          <span className="muted small">{user.name ?? user.email}</span>
          <Link href="/two-step/setup" className="small app-user-link">Two-step sign-in</Link>
          <form action={logoutAction}>
            <button type="submit" className="btn-link">Sign out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
