/**
 * Normalizing typed answers and building the on-screen result listings.
 * Pure functions with no database access, so they're easy to test.
 */

const NUMERIC = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const THOUSANDS = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

/**
 * Normalizes a typed answer so equivalent answers group together:
 * Unicode NFKC, trimmed, internal whitespace collapsed, lowercased, and numbers
 * canonicalized ("5", "5.0", " +5 ", "5.00" → "5"; "1,000" → "1000").
 * Returns null for an empty answer.
 */
export function normalizeTypedValue(raw: string): string | null {
  const text = raw.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (text === "") return null;
  const compact = text.replace(/ /g, "");
  if (NUMERIC.test(compact) || THOUSANDS.test(compact)) {
    const n = Number(compact.replace(/,/g, ""));
    if (Number.isFinite(n)) return String(n === 0 ? 0 : n);
  }
  return text.toLowerCase();
}

export type ResultRow = { key: string; label: string; count: number; percent: number };

/** Percent of total with one decimal place; 0 when there are no responses. */
export function percentOf(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 1000) / 10;
}

/** Yes/No results: both rows always present, Yes first. */
export function yesNoResults(yes: number, no: number): ResultRow[] {
  const total = yes + no;
  return [
    { key: "yes", label: "Yes", count: yes, percent: percentOf(yes, total) },
    { key: "no", label: "No", count: no, percent: percentOf(no, total) },
  ];
}

/**
 * Predefined-choice results in the order the facilitator entered them,
 * including choices nobody picked.
 */
export function choiceResults(
  options: Array<{ id: number; label: string }>,
  counts: Map<number, number>,
): ResultRow[] {
  const total = options.reduce((sum, o) => sum + (counts.get(o.id) ?? 0), 0);
  return options.map((o) => {
    const count = counts.get(o.id) ?? 0;
    return { key: String(o.id), label: o.label, count, percent: percentOf(count, total) };
  });
}

/**
 * Pick-several results in the order the facilitator entered the choices,
 * including choices nobody picked. Each percentage is of the people who
 * answered, so the column can add up to more than 100%.
 */
export function multiChoiceResults(
  options: Array<{ id: number; label: string }>,
  counts: Map<number, number>,
  respondents: number,
): ResultRow[] {
  return options.map((o) => {
    const count = counts.get(o.id) ?? 0;
    return { key: String(o.id), label: o.label, count, percent: percentOf(count, respondents) };
  });
}

/**
 * Typed-value results: grouped by normalized value, sorted by count (highest
 * first, ties alphabetical), top N shown and the rest folded into "Other".
 * `groups` maps normalized value → { label shown, count }.
 */
export function typedResults(
  groups: Map<string, { label: string; count: number }>,
  topN = 10,
): ResultRow[] {
  const all = [...groups.entries()]
    .map(([key, g]) => ({ key, label: g.label, count: g.count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const total = all.reduce((sum, r) => sum + r.count, 0);
  const shown = all.slice(0, topN).map((r) => ({ ...r, percent: percentOf(r.count, total) }));
  const rest = all.slice(topN);
  if (rest.length > 0) {
    const otherCount = rest.reduce((sum, r) => sum + r.count, 0);
    shown.push({ key: "__other__", label: `Other (${rest.length})`, count: otherCount, percent: percentOf(otherCount, total) });
  }
  return shown;
}

/** Builds typed-value groups from raw answers (first spelling seen becomes the label). */
export function groupTypedValues(rawValues: string[]): Map<string, { label: string; count: number }> {
  const groups = new Map<string, { label: string; count: number }>();
  for (const raw of rawValues) {
    const key = normalizeTypedValue(raw);
    if (key === null) continue;
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else groups.set(key, { label: raw.normalize("NFKC").trim().replace(/\s+/g, " "), count: 1 });
  }
  return groups;
}
