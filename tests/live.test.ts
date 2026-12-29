import { describe, expect, it } from "vitest";
import { CODE_RE, isAcceptingAnswers, normalizeCode, randomCode } from "../lib/session-rules";
import { deleteSessionWarning, isDeletable, mayDeleteSession } from "../lib/session-delete";
import { sameAnswer, validateAnswer } from "../lib/answers";

describe("join codes", () => {
  it("generates readable 6-character codes", () => {
    for (let i = 0; i < 200; i++) {
      const c = randomCode();
      expect(c).toMatch(CODE_RE);
      expect(c).not.toMatch(/[01OIL]/);
    }
  });
  it("normalizes what people type", () => {
    expect(normalizeCode(" abc-123 ")).toBe("ABC123");
  });
});

describe("deleting sessions", () => {
  it("lets admins delete any session and facilitators only their own", () => {
    expect(mayDeleteSession("admin", 1, 2)).toBe(true);
    expect(mayDeleteSession("admin", 1, null)).toBe(true);
    expect(mayDeleteSession("facilitator", 1, 1)).toBe(true);
    expect(mayDeleteSession("facilitator", 1, 2)).toBe(false);
    expect(mayDeleteSession("facilitator", 1, null)).toBe(false);
  });
  it("blocks only live sessions", () => {
    expect(isDeletable("live")).toBe(false);
    expect(isDeletable("lobby")).toBe(true);
    expect(isDeletable("ended")).toBe(true);
  });
  it("says what will be lost", () => {
    const s = { code: "U7XR3Z", status: "ended" as const, startedAt: new Date("2026-12-28T18:00:00Z"), joined: 42, collectsNames: false };
    expect(deleteSessionWarning(s)).toBe("Delete session U7XR3Z from 2026-12-28? This permanently removes 42 participants and all of their answers. This can't be undone.");
    expect(deleteSessionWarning({ ...s, joined: 1, collectsNames: true })).toContain("1 participant, including names and emails, and");
    expect(deleteSessionWarning({ ...s, joined: 0 })).toContain("Nobody has joined it");
    expect(deleteSessionWarning({ ...s, status: "lobby", joined: 3 })).toContain("hasn't started yet, but 3 participants joined");
  });
});

describe("isAcceptingAnswers", () => {
  const now = new Date("2026-12-13T12:00:00Z");
  const base = { status: "live" as const, currentSessionQuestionId: 5, questionClosedAt: null, questionClosesAt: null };
  it("accepts on an open untimed question", () => expect(isAcceptingAnswers(base, now)).toBe(true));
  it("accepts until the deadline, then refuses", () => {
    expect(isAcceptingAnswers({ ...base, questionClosesAt: new Date(now.getTime() + 1) }, now)).toBe(true);
    expect(isAcceptingAnswers({ ...base, questionClosesAt: new Date(now.getTime() - 1) }, now)).toBe(false);
  });
  it("refuses when closed, not live, or no question", () => {
    expect(isAcceptingAnswers({ ...base, questionClosedAt: now }, now)).toBe(false);
    expect(isAcceptingAnswers({ ...base, status: "lobby" }, now)).toBe(false);
    expect(isAcceptingAnswers({ ...base, status: "ended" }, now)).toBe(false);
    expect(isAcceptingAnswers({ ...base, currentSessionQuestionId: null }, now)).toBe(false);
  });
});

describe("validateAnswer", () => {
  it("handles yes/no", () => {
    expect(validateAnswer({ answerType: "yes_no", options: null }, { yesNo: true })).toMatchObject({ ok: true, answer: { yesNo: true } });
    expect(validateAnswer({ answerType: "yes_no", options: null }, { yesNo: "yes" }).ok).toBe(false);
  });
  it("only accepts listed choices", () => {
    const q = { answerType: "value_choice" as const, options: [{ id: 7, label: "Red" }] };
    expect(validateAnswer(q, { optionId: 7 })).toMatchObject({ ok: true, columns: { optionId: 7 } });
    expect(validateAnswer(q, { optionId: 8 }).ok).toBe(false);
  });
  it("normalizes typed answers and enforces limits", () => {
    const q = { answerType: "value_text" as const, options: null, maxLength: 10 };
    expect(validateAnswer(q, { value: "  Blue  sky " })).toMatchObject({ ok: true, columns: { valueRaw: "Blue sky", valueNormalized: "blue sky" } });
    expect(validateAnswer(q, { value: "x".repeat(11) }).ok).toBe(false);
    expect(validateAnswer(q, { value: "   " }).ok).toBe(false);
    const num = { ...q, numericOnly: true };
    expect(validateAnswer(num, { value: "5.0" })).toMatchObject({ ok: true, columns: { valueNormalized: "5" } });
    expect(validateAnswer(num, { value: "five" }).ok).toBe(false);
  });
  it("detects unchanged answers", () => {
    const a = { yesNo: true, optionId: null, valueRaw: null, valueNormalized: null };
    expect(sameAnswer(a, { ...a })).toBe(true);
    expect(sameAnswer(a, { ...a, yesNo: false })).toBe(false);
  });
});
