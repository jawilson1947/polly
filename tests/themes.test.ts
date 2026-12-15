import { describe, expect, it } from "vitest";
import { cleanFontName, contrast, normalizeHex, parseTheme, resolveLook, themeFromDeck, defaultTheme, builtInThemes } from "../lib/themes";

const office = { dark1: "000000", light1: "FFFFFF", dark2: "0E2841", light2: "E8E8E8", accent1: "156082", accent2: "E97132", accent3: "196B24", accent4: "0F9ED5", accent5: "A02B93", accent6: "4EA72E" };

describe("themes", () => {
  it("normalizes colors", () => {
    expect(normalizeHex("ffa500")).toBe("#FFA500");
    expect(normalizeHex("#abc")).toBe("#AABBCC");
    expect(normalizeHex("orange")).toBeNull();
  });
  it("builds a light theme from the Office theme", () => {
    const t = themeFromDeck(office, null, "Aptos Display")!;
    expect(t.bg).toBe("#FFFFFF");
    expect(t.fg).toBe("#000000");
    expect(t.accent).toBe("#156082");
    expect(t.font).toBe("Aptos Display");
  });
  it("uses a dark slide background and keeps text and accent readable", () => {
    const t = themeFromDeck({ ...office, accent1: "0E2841" }, "#0E2841", null)!;
    expect(t.bg).toBe("#0E2841");
    expect(t.fg).toBe("#FFFFFF");
    expect(contrast(t.accent, t.bg)).toBeGreaterThanOrEqual(3);
    expect(t.accent).not.toBe("#0E2841");
  });
  it("ignores theme font placeholders and odd names", () => {
    expect(cleanFontName("+mj-lt")).toBeNull();
    expect(cleanFontName('Arial"; }')).toBeNull();
    expect(cleanFontName("Gill Sans MT")).toBe("Gill Sans MT");
  });
  it("validates themes from the browser", () => {
    expect(parseTheme({ bg: "#fff", fg: "#000000", muted: "#555555", accent: "#156082", line: "#dddddd", font: "Georgia" })?.bg).toBe("#FFFFFF");
    expect(parseTheme({ bg: "red" })).toBeNull();
    expect(parseTheme({ bg: "#fff", fg: "#000", muted: "#555", accent: "#156", line: "#ddd", font: "x</style>" })?.font).toBeNull();
  });
  it("resolves the look", () => {
    const deck = themeFromDeck(office, "#0E2841", null)!;
    expect(resolveLook("deck", deck)).toBe(deck);
    expect(resolveLook("deck", null)).toBe(defaultTheme);
    expect(resolveLook("midnight", deck)).toBe(builtInThemes[1].theme);
    expect(resolveLook(undefined, null)).toBe(defaultTheme);
  });
});
