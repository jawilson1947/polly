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
  maxPicks?: number | null;
};

const NONE: AnswerColumns = { yesNo: null, optionId: null, valueRaw: null, valueNormalized: null };

const NUMBER_RE = /^-?\d+(\.\d+)?$/;

/** Checks a submitted answer against the question and returns the columns to store. */
export function validateAnswer(
  q: QuestionShape,
  body: { yesNo?: unknown; optionId?: unknown; optionIds?: unknown; value?: unknown },
):
  | { ok: true; columns: AnswerColumns; /** value_multi: picked option ids, sorted; otherwise empty. */ choices: number[]; answer: NonNullable<MyAnswer> }
  | { ok: false; error: string } {
  if (q.answerType === "yes_no") {
    if (typeof body.yesNo !== "boolean") return { ok: false, error: "Choose Yes or No." };
    return { ok: true, columns: { ...NONE, yesNo: body.yesNo }, choices: [], answer: { yesNo: body.yesNo } };
  }
  if (q.answerType === "value_choice") {
    const id = Number(body.optionId);
    if (!Number.isInteger(id) || !(q.options ?? []).some((o) => o.id === id)) return { ok: false, error: "Choose one of the options." };
    return { ok: true, columns: { ...NONE, optionId: id }, choices: [], answer: { optionId: id } };
  }
  if (q.answerType === "value_multi") {
    if (!Array.isArray(body.optionIds)) return { ok: false, error: "Pick at least one option." };
    const valid = new Set((q.options ?? []).map((o) => o.id));
    const ids = [...new Set(body.optionIds.map(Number))];
    if (ids.some((id) => !Number.isInteger(id) || !valid.has(id))) return { ok: false, error: "Choose from the options shown." };
    if (ids.length === 0) return { ok: false, error: "Pick at least one option." };
    if (q.maxPicks && ids.length > q.maxPicks) return { ok: false, error: `Pick up to ${q.maxPicks}.` };
    ids.sort((a, b) => a - b);
    return { ok: true, columns: { ...NONE }, choices: ids, answer: { optionIds: ids } };
  }
  const raw = typeof body.value === "string" ? body.value.normalize("NFKC").trim().replace(/\s+/g, " ") : "";
  const max = Math.min(q.maxLength ?? 100, 500);
  if (!raw) return { ok: false, error: "Type an answer." };
  if (raw.length > max) return { ok: false, error: `Keep it to ${max} characters.` };
  const normalized = normalizeTypedValue(raw);
  if (normalized === null) return { ok: false, error: "Type an answer." };
  if (q.numericOnly && !NUMBER_RE.test(normalized)) return { ok: false, error: "Enter a number." };
  return { ok: true, columns: { ...NONE, valueRaw: raw, valueNormalized: normalized }, choices: [], answer: { value: raw } };
}

export function sameAnswer(a: AnswerColumns, b: AnswerColumns): boolean {
  return a.yesNo === b.yesNo && a.optionId === b.optionId && a.valueNormalized === b.valueNormalized && a.valueRaw === b.valueRaw;
}

/** True when two sorted lists of picked option ids are the same. */
export function sameChoices(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}
