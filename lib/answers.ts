import { normalizeTypedValue } from "./tally";
import type { AnswerType, MyAnswer } from "./live-types";

export type AnswerColumns = {
  yesNo: boolean | null;
  optionId: number | null;
  valueRaw: string | null;
  valueNormalized: string | null;
};

type QuestionShape = {
  answerType: AnswerType;
  options: Array<{ id: number; label: string }> | null;
  maxLength?: number;
  numericOnly?: boolean;
};

const NUMBER_RE = /^-?\d+(\.\d+)?$/;

/** Checks a submitted answer against the question and returns the columns to store. */
export function validateAnswer(
  q: QuestionShape,
  body: { yesNo?: unknown; optionId?: unknown; value?: unknown },
): { ok: true; columns: AnswerColumns; answer: NonNullable<MyAnswer> } | { ok: false; error: string } {
  if (q.answerType === "yes_no") {
    if (typeof body.yesNo !== "boolean") return { ok: false, error: "Choose Yes or No." };
    return { ok: true, columns: { yesNo: body.yesNo, optionId: null, valueRaw: null, valueNormalized: null }, answer: { yesNo: body.yesNo } };
  }
  if (q.answerType === "value_choice") {
    const id = Number(body.optionId);
    if (!Number.isInteger(id) || !(q.options ?? []).some((o) => o.id === id)) return { ok: false, error: "Choose one of the options." };
    return { ok: true, columns: { yesNo: null, optionId: id, valueRaw: null, valueNormalized: null }, answer: { optionId: id } };
  }
  const raw = typeof body.value === "string" ? body.value.normalize("NFKC").trim().replace(/\s+/g, " ") : "";
  const max = Math.min(q.maxLength ?? 100, 500);
  if (!raw) return { ok: false, error: "Type an answer." };
  if (raw.length > max) return { ok: false, error: `Keep it to ${max} characters.` };
  const normalized = normalizeTypedValue(raw);
  if (normalized === null) return { ok: false, error: "Type an answer." };
  if (q.numericOnly && !NUMBER_RE.test(normalized)) return { ok: false, error: "Enter a number." };
  return { ok: true, columns: { yesNo: null, optionId: null, valueRaw: raw, valueNormalized: normalized }, answer: { value: raw } };
}

export function sameAnswer(a: AnswerColumns, b: AnswerColumns): boolean {
  return a.yesNo === b.yesNo && a.optionId === b.optionId && a.valueNormalized === b.valueNormalized && a.valueRaw === b.valueRaw;
}
