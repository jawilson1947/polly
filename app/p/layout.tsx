import type { ReactNode } from "react";
import type { Viewport } from "next";
import { SiteFooter } from "@/components/site/SiteFooter";

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f3b37" };

export default function JoinLayout({ children }: { children: ReactNode }) {
  return (
    <div className="phone-shell">
      {children}
      <SiteFooter />
    </div>
  );
}
