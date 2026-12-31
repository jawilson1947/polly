import "server-only";
import {
  addTime,
  buildPublicState,
  closeQuestion,
  computeResults,
  endSession,
  getSession,
  openQuestion,
  publishResults,
  publishState,
  reloadSession,
} from "@/lib/sessions";
import { joinedCount } from "@/lib/participants";
import type { LiveResults, PublicState } from "@/lib/live-types";

export type ConsoleUpdate = { ok: boolean; state: PublicState; results: LiveResults | null; joined: number };

export type ControlCommand =
  /** A slide opens its question by number and says when it appeared (slideShownAt), so asking twice is safe. */
  | { op: "open"; questionId?: number; position?: number; slideShownAt?: number }
  | { op: "addTime"; seconds: number }
  /** onlyIfExpired: close only when the timer ran out. onlyQuestionId: close only if that question is current. */
  | { op: "close"; onlyIfExpired?: boolean; onlyQuestionId?: number; slideShownAt?: number }
  | { op: "end" };

const clock = (ms: unknown) => (Number.isSafeInteger(ms) && Number(ms) > 0 ? Number(ms) : undefined);

/** Runs a facilitator command on a session of the given organization. Shared by the console, presenter and add-in. */
export async function runControl(tenantId: number, sessionId: number, cmd: ControlCommand): Promise<ConsoleUpdate | null> {
  const s = await getSession(tenantId, sessionId);
  if (!s) return null;
  let ok = false;
  switch (cmd?.op) {
    case "open":
      ok = await openQuestion(s.id, cmd.position ? { position: Number(cmd.position) } : { id: Number(cmd.questionId) }, clock(cmd.slideShownAt));
      break;
    case "addTime":
      ok = [15, 30, 60].includes(Number(cmd.seconds)) && (await addTime(s.id, Number(cmd.seconds)));
      break;
    case "close":
      ok = await closeQuestion(s.id, { onlyIfExpired: !!cmd.onlyIfExpired, onlyQuestionId: Number(cmd.onlyQuestionId) || undefined, slideShownAt: clock(cmd.slideShownAt) });
      break;
    case "end":
      ok = await endSession(s.id);
      break;
  }
  const fresh = await reloadSession(s.id);
  if (!fresh) return null;
  const state = ok ? await publishState(fresh) : await buildPublicState(fresh);
  const results = fresh.currentSessionQuestionId
    ? ok && cmd.op === "open"
      ? await publishResults(fresh.id, fresh.currentSessionQuestionId)
      : await computeResults(fresh.currentSessionQuestionId)
    : null;
  return { ok, state, results, joined: await joinedCount(fresh.id) };
}
