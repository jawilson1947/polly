import { randomInt } from "node:crypto";

// No 0/O, 1/I/L, so codes are easy to read off a screen and type on a phone.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;
export const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function randomCode(): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

type SessionTiming = {
  status: "lobby" | "live" | "ended";
  currentSessionQuestionId: number | null;
  questionClosedAt: Date | null;
  questionClosesAt: Date | null;
};

/** True when the current question can still accept answers at time `now`. */
export function isAcceptingAnswers(s: SessionTiming, now = new Date()): boolean {
  if (s.status !== "live" || !s.currentSessionQuestionId || s.questionClosedAt) return false;
  return s.questionClosesAt === null || now.getTime() <= s.questionClosesAt.getTime();
}
