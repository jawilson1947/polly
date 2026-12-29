"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth/guards";
import { deleteSession, startSession } from "@/lib/sessions";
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

/** One entry point for the console's buttons. Returns fresh state so the console updates even without Ably. */
export async function sessionControlAction(sessionId: number, cmd: ControlCommand): Promise<ConsoleUpdate | null> {
  const ctx = await requireTenant();
  return runControl(ctx.tenant.id, sessionId, cmd);
}
