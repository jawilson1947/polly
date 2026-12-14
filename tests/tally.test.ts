import { describe, expect, it } from "vitest";
import {
  choiceResults,
  groupTypedValues,
  normalizeTypedValue,
  percentOf,
  typedResults,
  yesNoResults,
} from "../lib/tally";

describe("normalizeTypedValue", () => {
  it("groups case and spacing variants", () => {
    expect(normalizeTypedValue("  Blue ")).toBe("blue");
    expect(normalizeTypedValue("BLUE")).toBe("blue");
    expect(normalizeTypedValue("New   York")).toBe("new york");
  });
  it("canonicalizes numbers", () => {
    for (const v of ["5", "5.0", " 5 ", "+5", "5.00", "05"]) expect(normalizeTypedValue(v)).toBe("5");
    expect(normalizeTypedValue("1,000")).toBe("1000");
    expect(normalizeTypedValue("-0")).toBe("0");
    expect(normalizeTypedValue(".5")).toBe("0.5");
  });
  it("leaves non-numbers alone", () => {
    expect(normalizeTypedValue("5 apples")).toBe("5 apples");
    expect(normalizeTypedValue("1,00")).toBe("1,00");
  });
  it("treats blank as no answer", () => {
    expect(normalizeTypedValue("   ")).toBeNull();
  });
  it("applies Unicode compatibility folding", () => {
    expect(normalizeTypedValue("ＡＢＣ")).toBe("abc"); // full-width letters
  });
});

describe("results", () => {
  it("computes percentages with one decimal", () => {
    expect(percentOf(1, 3)).toBe(33.3);
    expect(percentOf(0, 0)).toBe(0);
  });
  it("always lists Yes then No", () => {
    expect(yesNoResults(3, 1)).toEqual([
      { key: "yes", label: "Yes", count: 3, percent: 75 },
      { key: "no", label: "No", count: 1, percent: 25 },
    ]);
  });
  it("keeps choice order and zero-count choices", () => {
    const rows = choiceResults(
      [
        { id: 10, label: "Red" },
        { id: 11, label: "Blue" },
        { id: 12, label: "Green" },
      ],
      new Map([[11, 2], [10, 2]]),
    );
    expect(rows.map((r) => [r.label, r.count, r.percent])).toEqual([
      ["Red", 2, 50],
      ["Blue", 2, 50],
      ["Green", 0, 0],
    ]);
  });
  it("sorts typed groups and folds the tail into Other", () => {
    const groups = groupTypedValues(["Blue", "blue ", "Red", "5", "5.0", "5", "green", "  "]);
    expect(groups.get("blue")).toEqual({ label: "Blue", count: 2 });
    const rows = typedResults(groups, 2);
    expect(rows.map((r) => [r.label, r.count])).toEqual([
      ["5", 3],
      ["Blue", 2],
      ["Other (2)", 2],
    ]);
    expect(rows.reduce((s, r) => s + r.count, 0)).toBe(7);
  });
});
