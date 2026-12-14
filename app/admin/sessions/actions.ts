"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth/guards";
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
  startSession,
} from "@/lib/sessions";
import { joinedCount } from "@/lib/participants";
import type { LiveResults, PublicState } from "@/lib/live-types";

export async function startSessionAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant();
  const pollId = Number(formData.get("pollId"));
  const result = await startSession(ctx.tenant.id, ctx.user.id, pollId);
  if (result === "not_found") redirect("/admin");
  if (result === "no_questions") redirect(`/admin/polls/${pollId}?notice=no_questions`);
  revalidatePath(`/admin/polls/${pollId}`);
  redirect(`/admin/sessions/${result}`);
}

export type ConsoleUpdate = { ok: boolean; state: PublicState; results: LiveResults | null; joined: number };

type Op =
  | { op: "open"; questionId: number }
  | { op: "addTime"; seconds: number }
  | { op: "close"; onlyIfExpired?: boolean }
  | { op: "end" };

/** One entry point for the console's buttons. Returns fresh state so the console updates even without Ably. */
export async function sessionControlAction(sessionId: number, cmd: Op): Promise<ConsoleUpdate | null> {
  const ctx = await requireTenant();
  const s = await getSession(ctx.tenant.id, sessionId);
  if (!s) return null;
  let ok = false;
  switch (cmd.op) {
    case "open":
      ok = await openQuestion(s, Number(cmd.questionId));
      break;
    case "addTime":
      ok = [15, 30, 60].includes(cmd.seconds) && (await addTime(s, cmd.seconds));
      break;
    case "close":
      ok = await closeQuestion(s, { onlyIfExpired: !!cmd.onlyIfExpired });
      break;
    case "end":
      await endSession(s);
      ok = true;
      break;
  }
  const fresh = await reloadSession(s.id);
  const state = ok ? await publishState(fresh) : await buildPublicState(fresh);
  const results = fresh.currentSessionQuestionId
    ? ok && cmd.op === "open"
      ? await publishResults(fresh.id, fresh.currentSessionQuestionId)
      : await computeResults(fresh.currentSessionQuestionId)
    : null;
  return { ok, state, results, joined: await joinedCount(fresh.id) };
}
