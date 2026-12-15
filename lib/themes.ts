/**
 * Stage themes: the colors and title font of the join screen and question views,
 * on PowerPoint slides and in the full-screen presenter view.
 *
 * A theme is either one of Polly's built-in themes, or one read from the
 * PowerPoint deck ("Match this deck"). Shared by the browser and the server.
 */

export type StageTheme = {
  /** Background, text, secondary text, accent and divider colors, as #RRGGBB. */
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  line: string;
  /** Title font name, or null for Polly's standard font. */
  font: string | null;
};

export type BuiltInThemeId = "polly" | "midnight" | "slate" | "sunrise" | "forest" | "contrast";

export const builtInThemes: Array<{ id: BuiltInThemeId; name: string; theme: StageTheme }> = [
  { id: "polly", name: "Polly", theme: { bg: "#FFFFFF", fg: "#111318", muted: "#5B6170", accent: "#0E8F80", line: "#DCDFE4", font: null } },
  { id: "midnight", name: "Midnight", theme: { bg: "#0F1B2D", fg: "#F4F6FA", muted: "#A9B3C4", accent: "#F59E0B", line: "#2A3A55", font: null } },
  { id: "slate", name: "Slate", theme: { bg: "#F3F4F6", fg: "#1F2937", muted: "#5B6474", accent: "#2563EB", line: "#D5D9E0", font: null } },
  { id: "sunrise", name: "Sunrise", theme: { bg: "#FFF7ED", fg: "#3B1F0B", muted: "#7C5A43", accent: "#C2410C", line: "#F1DCC7", font: null } },
  { id: "forest", name: "Forest", theme: { bg: "#0F3B37", fg: "#F2FBF9", muted: "#A7CBC5", accent: "#F59E0B", line: "#2B5C56", font: null } },
  { id: "contrast", name: "High contrast", theme: { bg: "#000000", fg: "#FFFFFF", muted: "#E6E6E6", accent: "#FFD400", line: "#5C5C5C", font: null } },
];

export const defaultTheme: StageTheme = builtInThemes[0].theme;

export function builtInTheme(id: string | null | undefined): StageTheme | null {
  return builtInThemes.find((t) => t.id === id)?.theme ?? null;
}

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

/** "#abc", "ABCDEF" or "#abcdef" → "#ABCDEF"; anything else → null. */
export function normalizeHex(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let s = input.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s.toUpperCase()}` : null;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1–21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Mixes `a` toward `b` by `t` (0 = a, 1 = b). */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function isDark(theme: StageTheme): boolean {
  return luminance(theme.bg) < 0.25;
}

// ---------------------------------------------------------------------------
// From a PowerPoint deck
// ---------------------------------------------------------------------------

export type DeckColors = {
  dark1: string; light1: string; dark2: string; light2: string;
  accent1: string; accent2: string; accent3: string; accent4: string; accent5: string; accent6: string;
};

/** Cleans a font name read from PowerPoint. Theme placeholders such as "+mj-lt" aren't real names. */
export function cleanFontName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const s = name.trim();
  if (!s || s.startsWith("+") || s.length > 60) return null;
  return /^[\p{L}\p{N} .'&-]+$/u.test(s) ? s : null;
}

/**
 * Builds a stage theme from a slide's theme colors, its background color (when it's a
 * solid fill) and its title font. Text and accent colors are chosen so they stay readable
 * on the background.
 */
export function themeFromDeck(colors: Partial<DeckColors>, background: string | null, titleFont: string | null): StageTheme | null {
  const c = (k: keyof DeckColors) => normalizeHex(colors[k]);
  const bg = normalizeHex(background) ?? c("light1");
  if (!bg) return null;
  const textCandidates = [c("dark1"), c("light1"), c("dark2"), c("light2")].filter((x): x is string => !!x && x !== bg);
  const fg =
    textCandidates.find((x) => contrast(x, bg) >= 4.5) ??
    [...textCandidates, "#111318", "#FFFFFF"].sort((x, y) => contrast(y, bg) - contrast(x, bg))[0];
  const accents = (["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"] as const).map(c).filter((x): x is string => !!x);
  const accent = accents.find((x) => contrast(x, bg) >= 3) ?? fg;
  return { bg, fg, muted: mix(fg, bg, 0.3), accent, line: mix(fg, bg, 0.8), font: cleanFontName(titleFont) };
}

/** Validates a theme sent by a browser. Returns null if it isn't a valid theme. */
export function parseTheme(input: unknown): StageTheme | null {
  if (!input || typeof input !== "object") return null;
  const t = input as Record<string, unknown>;
  const bg = normalizeHex(t.bg), fg = normalizeHex(t.fg), muted = normalizeHex(t.muted), accent = normalizeHex(t.accent), line = normalizeHex(t.line);
  if (!bg || !fg || !muted || !accent || !line) return null;
  return { bg, fg, muted, accent, line, font: t.font == null ? null : cleanFontName(t.font) };
}

export function sameTheme(a: StageTheme | null, b: StageTheme | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** CSS variables for a stage container. */
export function themeVars(theme: StageTheme): Record<string, string> {
  const vars: Record<string, string> = {
    "--stage-bg": theme.bg,
    "--stage-fg": theme.fg,
    "--stage-muted": theme.muted,
    "--stage-accent": theme.accent,
    "--stage-line": theme.line,
  };
  if (theme.font) vars["--stage-heading-font"] = `"${theme.font}", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  return vars;
}

/** The theme a Polly slide shows: the deck's (when read), or one of Polly's themes. */
export function resolveLook(look: string | null | undefined, deckTheme: StageTheme | null | undefined): StageTheme {
  if (look === "deck") return deckTheme ?? defaultTheme;
  return builtInTheme(look) ?? defaultTheme;
}
