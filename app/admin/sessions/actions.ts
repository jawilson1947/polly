"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth/guards";
import { deleteSession, getSession, publishState, reloadSession, reopenSession, startSession } from "@/lib/sessions";
import { mayDeleteSession } from "@/lib/session-delete";
import { runControl, type ConsoleUpdate, type ControlCommand } from "@/lib/session-control";

export async function startSessionAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant();
  const pollId = Number(formData.get("pollId"));
  const result = await startSession(ctx.tenant.id, ctx.user.id, pollId);
  if (result === "not_found") redirect("/admin");
  if (result === "no_questions") redirect(`/admin/polls/${pollId}?notice=no_questions`);
  revalidatePath(`/admin/polls/${pollId}`);
  redirect(`/admin/sessions/${result}`);
}

/** Permanently deletes a session that isn't live, then returns to its poll with a message. */
export async function deleteSessionAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant();
  const { result, pollId } = await deleteSession(
    { tenantId: ctx.tenant.id, userId: ctx.user.id, role: ctx.role },
    Number(formData.get("sessionId")),
  );
  if (pollId === null) redirect("/admin?notice=session_gone");
  revalidatePath(`/admin/polls/${pollId}`);
  const all = formData.get("all") === "1" ? "&sessions=all" : "";
  redirect(`/admin/polls/${pollId}?notice=session_${result}${all}`);
}

/** Makes an ended session live again, keeping or clearing its answers, and opens its console, or returns to the poll with the reason it can't. */
export async function reopenSessionAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant();
  const id = Number(formData.get("sessionId"));
  const s = Number.isInteger(id) ? await getSession(ctx.tenant.id, id) : null;
  if (!s) redirect("/admin?notice=session_gone");
  const back = `/admin/polls/${s.pollId}`;
  if (!mayDeleteSession(ctx.role, ctx.user.id, s.startedBy)) redirect(`${back}?notice=session_not_allowed`);
  const result = await reopenSession(s, { clear: formData.get("board") === "clear" });
  revalidatePath(back);
  if (result === "other_open") redirect(`${back}?notice=session_other_open`);
  const fresh = result === "reopened" ? await reloadSession(s.id) : null;
  if (fresh) await publishState(fresh);
  redirect(`/admin/sessions/${s.id}`);
}

/** One entry point for the console's buttons. Returns fresh state so the console updates even without Ably. */
export async function sessionControlAction(sessionId: number, cmd: ControlCommand): Promise<ConsoleUpdate | null> {
  const ctx = await requireTenant();
  return runControl(ctx.tenant.id, sessionId, cmd);
}
