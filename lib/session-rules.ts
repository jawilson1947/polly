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

/** Organization admins may delete any session; facilitators only the ones they started. */
export function mayDeleteSession(role: "admin" | "facilitator", userId: number, startedBy: number | null): boolean {
  return role === "admin" || startedBy === userId;
}

/** The warning shown before a session is deleted. */
export function deleteSessionWarning(s: { code: string; startedAt: Date | null; joined: number; collectsNames: boolean }): string {
  const when = s.startedAt ? ` from ${s.startedAt.toISOString().slice(0, 10)}` : "";
  const what =
    s.joined === 0
      ? "Nobody joined it, so there are no answers to lose."
      : `This permanently removes ${s.joined} participant${s.joined === 1 ? "" : "s"}${s.collectsNames ? ", including names and emails," : ""} and all of their answers.`;
  return `Delete session ${s.code}${when}? ${what} This can't be undone.`;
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
