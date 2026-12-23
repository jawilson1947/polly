import { describe, expect, it } from "vitest";
import { sameChoices, validateAnswer } from "../lib/answers";

const multi = (maxPicks: number | null = null) => ({
  answerType: "value_multi" as const,
  options: [
    { id: 10, label: "Music" },
    { id: 11, label: "Prayer" },
    { id: 12, label: "Sermon" },
  ],
  maxPicks,
});

describe("validateAnswer: pick several", () => {
  it("accepts picks, removes repeats and sorts them", () => {
    const v = validateAnswer(multi(), { optionIds: [12, 10, 12] });
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.choices).toEqual([10, 12]);
      expect(v.answer).toEqual({ optionIds: [10, 12] });
      expect(v.columns).toEqual({ yesNo: null, optionId: null, valueRaw: null, valueNormalized: null });
    }
  });

  it("needs at least one pick", () => {
    const v = validateAnswer(multi(), { optionIds: [] });
    expect(v).toEqual({ ok: false, error: "Pick at least one option." });
    expect(validateAnswer(multi(), {}).ok).toBe(false);
  });

  it("rejects options from another question", () => {
    expect(validateAnswer(multi(), { optionIds: [10, 99] })).toEqual({ ok: false, error: "Choose from the options shown." });
    expect(validateAnswer(multi(), { optionIds: ["x"] }).ok).toBe(false);
  });

  it("enforces the pick limit", () => {
    expect(validateAnswer(multi(2), { optionIds: [10, 11] }).ok).toBe(true);
    expect(validateAnswer(multi(2), { optionIds: [10, 11, 12] })).toEqual({ ok: false, error: "Pick up to 2." });
  });

  it("leaves the other types unchanged", () => {
    const one = validateAnswer({ ...multi(), answerType: "value_choice" }, { optionId: 11 });
    expect(one.ok && one.columns.optionId).toBe(11);
    expect(one.ok && one.choices).toEqual([]);
  });
});

describe("sameChoices", () => {
  it("compares sorted pick lists", () => {
    expect(sameChoices([10, 12], [10, 12])).toBe(true);
    expect(sameChoices([10], [10, 12])).toBe(false);
    expect(sameChoices([10, 11], [10, 12])).toBe(false);
  });
});
