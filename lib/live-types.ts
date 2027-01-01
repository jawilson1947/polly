// Shapes shared by the server, the phone pages and the facilitator console.
import type { StageTheme } from "@/lib/themes";
import type { ResultRow } from "./tally";
import type { answerTypes } from "./constants";

export type AnswerType = (typeof answerTypes)[number];
export type RegistrationMode = "anonymous" | "name" | "name_email" | "verified";

/** What every phone and screen may see about the session right now. */
export type PublicState = {
  sessionId: number;
  /** Goes up with every change. Missing only on a message sent by an older version of the site. */
  version?: number;
  /** Goes up when the answers are cleared, so a phone forgets the one it shows. */
  round?: number;
  code: string;
  pollName: string;
  status: "lobby" | "live" | "ended";
  registrationMode: RegistrationMode;
  /** Colors and title font for the presenter view; null uses Polly's look. */
  theme: StageTheme | null;
  /** Server clock (ms since epoch) when this state was produced, for countdown sync. */
  serverNow: number;
  question: null | {
    id: number; // session_questions.id
    number: number; // 1-based position
    total: number;
    prompt: string;
    answerType: AnswerType;
    options: Array<{ id: number; label: string }>;
    maxLength: number;
    numericOnly: boolean;
    /** value_multi: most choices a participant may pick; null means no limit. */
    maxPicks: number | null;
    timed: boolean;
    /** ms since epoch; null for an untimed question. */
    closesAt: number | null;
    /** true once the facilitator closed it or time ran out. */
    closed: boolean;
  };
};

/**
 * False when `next` is older than what's already on screen. Messages and page requests travel
 * separately, so "question 4 closed" can arrive after "question 5 opened".
 */
export function isCurrentState(shown: Pick<PublicState, "sessionId" | "version"> | null, next: Pick<PublicState, "sessionId" | "version">): boolean {
  if (!shown || shown.sessionId !== next.sessionId || shown.version === undefined || next.version === undefined) return true;
  return next.version >= shown.version;
}

/** A participant's own answer to the current question. */
export type MyAnswer = { yesNo?: boolean; optionId?: number; optionIds?: number[]; value?: string } | null;

/** Live results for the facilitator console / presentation screen. */
export type LiveResults = {
  sessionQuestionId: number;
  answerType: AnswerType;
  /** Number of people who answered (for value_multi, percentages are of this number). */
  total: number;
  changed: number;
  rows: ResultRow[];
};

/** Ably channel and event names. */
export const channels = {
  /** Phones and screens: question opened / time added / closed / ended. */
  state: (sessionId: number) => `session:${sessionId}`,
  /** Facilitator and presentation screens only. */
  results: (sessionId: number) => `session:${sessionId}:results`,
};
export const EVENTS = { state: "state", results: "results" } as const;
