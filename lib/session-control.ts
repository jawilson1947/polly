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
  | { op: "open"; questionId: number }
  | { op: "addTime"; seconds: number }
  /** onlyIfExpired: close only when the timer ran out. onlyQuestionId: close only if that question is current. */
  | { op: "close"; onlyIfExpired?: boolean; onlyQuestionId?: number }
  | { op: "end" };

/** Runs a facilitator command on a session of the given organization. Shared by the console, presenter and add-in. */
export async function runControl(tenantId: number, sessionId: number, cmd: ControlCommand): Promise<ConsoleUpdate | null> {
  const s = await getSession(tenantId, sessionId);
  if (!s) return null;
  let ok = false;
  switch (cmd?.op) {
    case "open":
      ok = await openQuestion(s, Number(cmd.questionId));
      break;
    case "addTime":
      ok = [15, 30, 60].includes(Number(cmd.seconds)) && (await addTime(s, Number(cmd.seconds)));
      break;
    case "close":
      if (cmd.onlyQuestionId && s.currentSessionQuestionId !== Number(cmd.onlyQuestionId)) break;
      ok = await closeQuestion(s, { onlyIfExpired: !!cmd.onlyIfExpired });
      break;
    case "end":
      if (s.status !== "ended") {
        await endSession(s);
        ok = true;
      }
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
