// Polly brand: the parrot mark and the "Polly" wordmark (Nunito 900).
export const BRAND = { teal: "#0E8F80", ink: "#0F3B37", beak: "#F59E0B" } as const;

/** The parrot mark. `tone="light"` is the version for dark or coloured backgrounds. */
export function PollyMark({ size = 32, tone = "color", title }: { size?: number; tone?: "color" | "light"; title?: string }) {
  const body = tone === "light" ? "#FFFFFF" : BRAND.teal;
  const eye = tone === "light" ? BRAND.teal : "#FFFFFF";
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ flexShrink: 0, display: "block" }}
    >
      <path d="M14 20c-1-9 7-15 15-12-6 2-8 6-7 9z" fill={body} />
      <circle cx="28" cy="36" r="21" fill={body} />
      <path d="M42 24c12 1 18 10 15 22-3-6-8-8-14-7z" fill={BRAND.beak} />
      <circle cx="35" cy="29" r="6" fill={eye} />
      <circle cx="36.5" cy="29" r="3" fill="#10201F" />
    </svg>
  );
}

/** Mark + wordmark. `size` is the wordmark's font size in px. */
export function PollyLogo({ size = 22, tone = "color" }: { size?: number; tone?: "color" | "light" }) {
  return (
    <span className="polly-logo" style={{ gap: Math.round(size * 0.22) }}>
      <PollyMark size={Math.round(size * 1.15)} tone={tone} />
      <span
        className="polly-wordmark"
        style={{ fontSize: size, color: tone === "light" ? "#FFFFFF" : BRAND.ink }}
      >
        Polly
      </span>
    </span>
  );
}
