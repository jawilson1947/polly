import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { tenantMembers, tenants, users, type TenantRole } from "@/db/schema";
import { normalizeEmail } from "@/lib/auth/crypto";
import { issueToken } from "@/lib/auth/tokens";
import { inviteEmail, sendEmail } from "@/lib/email";
import { manifestPath } from "@/lib/addin-setup";
import { appBaseUrl } from "@/lib/urls";

export type InviteResult = { ok: true; created: boolean } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Adds a person to an organization and emails them. New people get a link to set
 * their password; people who already have an account get a link to sign in.
 */
export async function inviteMember(opts: {
  tenantId: number;
  email: string;
  name?: string | null;
  role: TenantRole;
  inviterName: string;
}): Promise<InviteResult> {
  const email = normalizeEmail(opts.email);
  if (!EMAIL_RE.test(email) || email.length > 254) return { ok: false, error: "Enter a valid email address." };
  const db = getDb();

  const [tenant] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, opts.tenantId)).limit(1);
  if (!tenant) return { ok: false, error: "Organization not found." };

  let [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash, name: users.name })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  let created = false;
  if (!user) {
    const [ins] = await db.insert(users).values({ email, name: opts.name?.trim() || null }).$returningId();
    user = { id: ins.id, passwordHash: null, name: opts.name?.trim() || null };
    created = true;
  }

  const [existing] = await db
    .select({ role: tenantMembers.role })
    .from(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, opts.tenantId), eq(tenantMembers.userId, user.id)))
    .limit(1);
  if (existing) return { ok: false, error: "That person is already a member of this organization." };

  await db.insert(tenantMembers).values({ tenantId: opts.tenantId, userId: user.id, role: opts.role });
  await sendInvite({ userId: user.id, email, hasPassword: !!user.passwordHash, orgName: tenant.name, role: opts.role, inviterName: opts.inviterName });
  return { ok: true, created };
}

/** (Re)sends the invitation email for an existing member. */
export async function sendInvite(opts: {
  userId: number;
  email: string;
  hasPassword: boolean;
  orgName: string;
  role: TenantRole;
  inviterName: string;
}): Promise<void> {
  const base = await appBaseUrl();
  const link = opts.hasPassword
    ? `${base}/login`
    : `${base}/accept-invite?token=${encodeURIComponent(await issueToken(opts.userId, "invite"))}`;
  await sendEmail(
    inviteEmail({
      to: opts.email,
      orgName: opts.orgName,
      role: opts.role,
      inviterName: opts.inviterName,
      link,
      twoStepUrl: `${base}/two-step/setup`,
      addinSetupUrl: `${base}/admin/addin`,
      manifestUrl: `${base}${manifestPath}`,
    }),
  );
}
