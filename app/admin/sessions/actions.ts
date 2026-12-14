"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/auth/guards";
import { startSession } from "@/lib/sessions";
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

/** One entry point for the console's buttons. Returns fresh state so the console updates even without Ably. */
export async function sessionControlAction(sessionId: number, cmd: ControlCommand): Promise<ConsoleUpdate | null> {
  const ctx = await requireTenant();
  return runControl(ctx.tenant.id, sessionId, cmd);
}
