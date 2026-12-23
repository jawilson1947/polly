import { describe, expect, it } from "vitest";
import { describeIssues, effectiveMaxPicks, effectiveTimer, pollInput } from "../lib/poll-input";

const base = {
  name: "Check-in",
  responseTimerSeconds: 30,
  registrationMode: "anonymous",
  questions: [] as unknown[],
};
const q = (over: Record<string, unknown> = {}) => ({
  prompt: "Coffee?",
  answerType: "yes_no",
  timerEnabled: true,
  timerSeconds: null,
  options: [],
  ...over,
});

describe("pollInput", () => {
  it("accepts a valid poll with each answer type", () => {
    const r = pollInput.safeParse({
      ...base,
      questions: [
        q(),
        q({ answerType: "value_choice", options: [{ label: "Red" }, { label: "Blue" }], timerSeconds: 60 }),
        q({ answerType: "value_text", timerEnabled: false, maxLength: 50, numericOnly: true }),
      ],
    });
    expect(r.success).toBe(true);
  });

  it("requires a name", () => {
    const r = pollInput.safeParse({ ...base, name: "  " });
    expect(r.success).toBe(false);
    if (!r.success) expect(describeIssues(r.error)).toBe("Give the poll a name.");
  });

  it("needs at least two distinct choices", () => {
    const one = pollInput.safeParse({ ...base, questions: [q({ answerType: "value_choice", options: [{ label: "Red" }] })] });
    expect(one.success).toBe(false);
    if (!one.success) expect(describeIssues(one.error)).toMatch(/^Question 1: .*at least 2 choices/);
    const dup = pollInput.safeParse({ ...base, questions: [q({ answerType: "value_choice", options: [{ label: "Red" }, { label: "red " }] })] });
    expect(dup.success).toBe(false);
    if (!dup.success) expect(describeIssues(dup.error)).toMatch(/listed twice/);
  });

  it("keeps timers within limits", () => {
    expect(pollInput.safeParse({ ...base, responseTimerSeconds: 2 }).success).toBe(false);
    expect(pollInput.safeParse({ ...base, questions: [q({ timerSeconds: 99999 })] }).success).toBe(false);
  });
});

describe("effectiveTimer", () => {
  const poll = { responseTimerSeconds: 30 };
  it("uses the poll default, the override, or none", () => {
    expect(effectiveTimer(poll, { timerEnabled: true, timerSeconds: null })).toBe(30);
    expect(effectiveTimer(poll, { timerEnabled: true, timerSeconds: 60 })).toBe(60);
    expect(effectiveTimer(poll, { timerEnabled: false, timerSeconds: 60 })).toBeNull();
  });
});

describe("pick several (value_multi)", () => {
  const multi = (over: Record<string, unknown> = {}) =>
    q({ answerType: "value_multi", options: [{ label: "Music" }, { label: "Prayer" }, { label: "Sermon" }], ...over });

  it("accepts choices with and without a limit", () => {
    expect(pollInput.safeParse({ ...base, questions: [multi()] }).success).toBe(true);
    expect(pollInput.safeParse({ ...base, questions: [multi({ maxPicks: 2 })] }).success).toBe(true);
    expect(pollInput.safeParse({ ...base, questions: [multi({ maxPicks: null })] }).success).toBe(true);
  });

  it("uses the same choice rules as pick one", () => {
    const one = pollInput.safeParse({ ...base, questions: [multi({ options: [{ label: "Music" }] })] });
    expect(one.success).toBe(false);
    if (!one.success) expect(describeIssues(one.error)).toMatch(/at least 2 choices/);
    const dup = pollInput.safeParse({ ...base, questions: [multi({ options: [{ label: "Music" }, { label: "music" }] })] });
    expect(dup.success).toBe(false);
  });

  it("keeps the limit between 1 and the number of choices", () => {
    const zero = pollInput.safeParse({ ...base, questions: [multi({ maxPicks: 0 })] });
    expect(zero.success).toBe(false);
    const tooMany = pollInput.safeParse({ ...base, questions: [multi({ maxPicks: 4 })] });
    expect(tooMany.success).toBe(false);
    if (!tooMany.success) expect(describeIssues(tooMany.error)).toBe("Question 1: 'Pick up to' can't be more than the number of choices.");
  });

  it("stores no limit when it allows every choice", () => {
    const opts = [{ label: "A" }, { label: "B" }, { label: "C" }];
    expect(effectiveMaxPicks({ answerType: "value_multi", maxPicks: 2, options: opts })).toBe(2);
    expect(effectiveMaxPicks({ answerType: "value_multi", maxPicks: 3, options: opts })).toBeNull();
    expect(effectiveMaxPicks({ answerType: "value_multi", maxPicks: null, options: opts })).toBeNull();
    expect(effectiveMaxPicks({ answerType: "value_choice", maxPicks: 2, options: opts })).toBeNull();
  });
});
