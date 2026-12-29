"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { tenantMembers, tenants, users, tenantRoles } from "@/db/schema";
import { isMember, requireTenant, requireUser, TENANT_COOKIE } from "@/lib/auth/guards";
import { inviteMember, sendInvite } from "@/lib/invitations";
import { resetMemberTwoStep } from "@/lib/auth/two-step-reset";
import { hideTwoStepTip } from "@/lib/two-step-tip";
import { deletePoll, loadPoll, savePoll } from "@/lib/polls";
import { describeIssues, pollInput } from "@/lib/poll-input";
import type { FormState } from "@/components/forms";

// ---- Organization switcher ----

export async function switchTenantAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const tenantId = Number(formData.get("tenantId"));
  if (Number.isInteger(tenantId) && (await isMember(user.id, tenantId))) {
    (await cookies()).set(TENANT_COOKIE, String(tenantId), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  redirect("/admin");
}

// ---- Users (admins only) ----

export async function inviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireTenant(["admin"]);
  const fields = {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    role: String(formData.get("role") ?? ""),
  };
  const role = z.enum(tenantRoles).safeParse(formData.get("role"));
  if (!role.success) return { error: "Choose a role.", fields };
  try {
    const result = await inviteMember({
      tenantId: ctx.tenant.id,
      email: String(formData.get("email") ?? ""),
      name: String(formData.get("name") ?? ""),
      role: role.data,
      inviterName: ctx.user.name ?? ctx.user.email,
    });
    if (!result.ok) return { error: result.error, fields };
  } catch (err) {
    console.error("invite failed", err);
    return { error: "The person was added, but the email couldn't be sent. Use Resend invitation." };
  }
  revalidatePath("/admin/users");
  return { message: "Invitation sent." };
}

async function adminCount(tenantId: number): Promise<number> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.role, "admin")));
  return row?.n ?? 0;
}

export async function changeRoleAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant(["admin"]);
  const userId = Number(formData.get("userId"));
  const role = z.enum(tenantRoles).parse(formData.get("role"));
  if (userId === ctx.user.id) return; // can't change your own role
  if (role === "facilitator") {
    const [target] = await getDb()
      .select({ role: tenantMembers.role })
      .from(tenantMembers)
      .where(and(eq(tenantMembers.tenantId, ctx.tenant.id), eq(tenantMembers.userId, userId)));
    if (target?.role === "admin" && (await adminCount(ctx.tenant.id)) <= 1) return; // keep at least one admin
  }
  await getDb()
    .update(tenantMembers)
    .set({ role })
    .where(and(eq(tenantMembers.tenantId, ctx.tenant.id), eq(tenantMembers.userId, userId)));
  revalidatePath("/admin/users");
}

export async function removeMemberAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant(["admin"]);
  const userId = Number(formData.get("userId"));
  if (userId === ctx.user.id) return; // can't remove yourself
  await getDb()
    .delete(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, ctx.tenant.id), eq(tenantMembers.userId, userId)));
  revalidatePath("/admin/users");
}

export async function resendInviteAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant(["admin"]);
  const userId = Number(formData.get("userId"));
  const [row] = await getDb()
    .select({ email: users.email, passwordHash: users.passwordHash, role: tenantMembers.role, orgName: tenants.name })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
    .where(and(eq(tenantMembers.tenantId, ctx.tenant.id), eq(tenantMembers.userId, userId)))
    .limit(1);
  if (!row) return;
  await sendInvite({
    userId,
    email: row.email,
    hasPassword: !!row.passwordHash,
    orgName: row.orgName,
    role: row.role,
    inviterName: ctx.user.name ?? ctx.user.email,
  });
  revalidatePath("/admin/users");
}

export async function hideTwoStepTipAction(): Promise<void> {
  const user = await requireUser();
  await hideTwoStepTip(user.id);
  revalidatePath("/admin");
}

/** For a member who lost their phone. The rules are checked again in resetMemberTwoStep. */
export async function resetTwoStepAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant(["admin"]);
  const done = await resetMemberTwoStep({
    tenantId: ctx.tenant.id,
    userId: Number(formData.get("userId")),
    actorId: ctx.user.id,
    actorName: ctx.user.name ?? ctx.user.email,
    asPlatform: false,
  });
  revalidatePath("/admin/users");
  redirect(`/admin/users?notice=${done ? "two_step_reset" : "two_step_not_reset"}`);
}

// ---- Polls (admins and facilitators) ----

export type SavePollResult = { ok: true; pollId: number } | { ok: false; error: string };

export async function savePollAction(pollId: number | null, data: unknown): Promise<SavePollResult> {
  const ctx = await requireTenant();
  const parsed = pollInput.safeParse(data);
  if (!parsed.success) return { ok: false, error: describeIssues(parsed.error) };
  try {
    const id = await savePoll({ tenantId: ctx.tenant.id, userId: ctx.user.id, pollId, input: parsed.data });
    if (id === null) return { ok: false, error: "This poll no longer exists." };
    revalidatePath("/admin");
    revalidatePath(`/admin/polls/${id}`);
    return { ok: true, pollId: id };
  } catch (err) {
    console.error("savePoll failed", err);
    return { ok: false, error: "The poll couldn't be saved. Please try again." };
  }
}

export async function duplicatePollAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant();
  const source = await loadPoll(ctx.tenant.id, Number(formData.get("pollId")));
  if (!source) redirect("/admin");
  const { id: _id, ...rest } = source;
  const name = `${rest.name} (copy)`.slice(0, 200);
  const newId = await savePoll({ tenantId: ctx.tenant.id, userId: ctx.user.id, pollId: null, input: { ...rest, name } });
  revalidatePath("/admin");
  redirect(`/admin/polls/${newId}`);
}

export async function deletePollAction(formData: FormData): Promise<void> {
  const ctx = await requireTenant();
  const pollId = Number(formData.get("pollId"));
  const result = await deletePoll(ctx.tenant.id, pollId);
  revalidatePath("/admin");
  if (result === "has_sessions") redirect(`/admin/polls/${pollId}?notice=has_sessions`);
  redirect("/admin?notice=deleted");
}
