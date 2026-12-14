import { describe, expect, it } from "vitest";
import { describeIssues, effectiveTimer, pollInput } from "../lib/poll-input";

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
