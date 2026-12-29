"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header links, with the current section marked. */
export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  // The longest match wins, so /admin/users marks Users and not Polls.
  const current = items
    .filter((n) => path === n.href || path.startsWith(`${n.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="app-nav" aria-label="Main">
      {items.map((n) => (
        <Link key={n.href} href={n.href} aria-current={n.href === current ? "page" : undefined}>{n.label}</Link>
      ))}
    </nav>
  );
}
