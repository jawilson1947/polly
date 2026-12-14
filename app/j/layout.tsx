import type { ReactNode } from "react";
import type { Viewport } from "next";

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#2f5bea" };

export default function JoinLayout({ children }: { children: ReactNode }) {
  return <div className="phone-shell">{children}</div>;
}
