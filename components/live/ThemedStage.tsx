import type { CSSProperties, ReactNode } from "react";
import { defaultTheme, isDark, themeVars, type StageTheme } from "@/lib/themes";

/** The sized container for a stage view, with the theme's colors and title font. */
export function ThemedStage({ theme, className = "", children }: { theme: StageTheme | null | undefined; className?: string; children: ReactNode }) {
  const t = theme ?? defaultTheme;
  return (
    <div className={`stage-host ${isDark(t) ? "stage-dark" : ""} ${className}`} style={themeVars(t) as CSSProperties}>
      {children}
    </div>
  );
}
