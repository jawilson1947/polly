"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { tenantMembers, tenants, users, tenantRoles } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { inviteMember, sendInvite } from "@/lib/invitations";
import { resetMemberTwoStep } from "@/lib/auth/two-step-reset";
import type { FormState } from "@/components/forms";
import { SLUG_RE, slugify } from "@/lib/slug";


const createTenantSchema = z.object({
  name: z.string().trim().min(1, "Enter the organization's name.").max(200),
  slug: z.string().trim().toLowerCase().optional(),
  adminEmail: z.string().trim().min(1, "Enter the admin's email."),
  adminName: z.string().trim().max(200).optional(),
});

export async function createTenantAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePlatformAdmin();
  const fields = { adminEmail: String(formData.get("adminEmail") ?? ""), adminName: String(formData.get("adminName") ?? "") };
  const parsed = createTenantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  const { name, adminEmail, adminName } = parsed.data;
  const slug = parsed.data.slug || slugify(name);
  if (!SLUG_RE.test(slug)) return { error: "The short name can use lowercase letters, numbers and dashes.", fields };

  const db = getDb();
  const [taken] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, slug)).limit(1);
  if (taken) return { error: `The short name "${slug}" is already used by another organization.`, fields };

  const [t] = await db.insert(tenants).values({ name, slug }).$returningId();
  const result = await inviteMember({
    tenantId: t.id,
    email: adminEmail,
    name: adminName,
    role: "admin",
    inviterName: me.name ?? "Polly",
  }).catch((err) => {
    console.error("createTenant: invite failed", err);
    return { ok: false as const, error: "The organization was created, but the invitation email couldn't be sent. Resend it from the organization page." };
  });
  revalidatePath("/platform");
  if (!result.ok) return { error: result.error };
  redirect(`/platform/tenants/${t.id}?created=1`);
}

export async function setTenantStatusAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const tenantId = Number(formData.get("tenantId"));
  const status = z.enum(["active", "suspended", "closed"]).parse(formData.get("status"));
  await getDb().update(tenants).set({ status, billingSuspendedAt: null }).where(eq(tenants.id, tenantId));
  revalidatePath(`/platform/tenants/${tenantId}`);
  revalidatePath("/platform");
}

export async function platformInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePlatformAdmin();
  const tenantId = Number(formData.get("tenantId"));
  const fields = {
    email: String(formData.get("email") ?? ""),
    name: String(formData.get("name") ?? ""),
    role: String(formData.get("role") ?? ""),
  };
  const role = z.enum(tenantRoles).safeParse(formData.get("role"));
  if (!role.success) return { error: "Choose a role.", fields };
  try {
    const result = await inviteMember({
      tenantId,
      email: String(formData.get("email") ?? ""),
      name: String(formData.get("name") ?? ""),
      role: role.data,
      inviterName: me.name ?? "Polly",
    });
    if (!result.ok) return { error: result.error, fields };
  } catch (err) {
    console.error("platformInvite failed", err);
    return { error: "The person was added, but the email couldn't be sent. Try Resend." };
  }
  revalidatePath(`/platform/tenants/${tenantId}`);
  return { message: "Invitation sent." };
}

export async function platformResetTwoStepAction(formData: FormData): Promise<void> {
  const me = await requirePlatformAdmin();
  const tenantId = Number(formData.get("tenantId"));
  await resetMemberTwoStep({ tenantId, userId: Number(formData.get("userId")), actorId: me.id, actorName: me.name ?? me.email, asPlatform: true });
  revalidatePath(`/platform/tenants/${tenantId}`);
}

export async function platformResendInviteAction(formData: FormData): Promise<void> {
  const me = await requirePlatformAdmin();
  const tenantId = Number(formData.get("tenantId"));
  const userId = Number(formData.get("userId"));
  const db = getDb();
  const [row] = await db
    .select({ email: users.email, passwordHash: users.passwordHash, role: tenantMembers.role, orgName: tenants.name })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, userId)))
    .limit(1);
  if (!row) return;
  await sendInvite({ userId, email: row.email, hasPassword: !!row.passwordHash, orgName: row.orgName, role: row.role, inviterName: me.name ?? "Polly" });
  revalidatePath(`/platform/tenants/${tenantId}`);
}
