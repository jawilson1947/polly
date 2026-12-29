import "server-only";
import { and, count, eq, inArray } from "drizzle-orm";
import { tenantMembers, users } from "@/db/schema";
import { resetTwoStep } from "@/lib/auth/mfa";
import { destroyAllSessions } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { sendEmail, twoStepResetEmail } from "@/lib/email";
import { appBaseUrl } from "@/lib/urls";

/**
 * Members whose two-step sign-in this organization's admins may reset: not platform admins,
 * and not people who also belong to another organization, since a reset affects both.
 */
export async function resettableByOrg(tenantId: number): Promise<Set<number>> {
  const db = getDb();
  const members = await db
    .select({ id: users.id })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(users.isPlatformAdmin, false)));
  if (members.length === 0) return new Set();
  const counts = await db
    .select({ id: tenantMembers.userId, n: count() })
    .from(tenantMembers)
    .where(inArray(tenantMembers.userId, members.map((m) => m.id)))
    .groupBy(tenantMembers.userId);
  return new Set(counts.filter((c) => c.n === 1).map((c) => c.id));
}

/** Turns two-step off for a member who lost their phone, signs them out everywhere and emails them. */
export async function resetMemberTwoStep(opts: { tenantId: number; userId: number; actorId: number; actorName: string; asPlatform: boolean }): Promise<boolean> {
  const { tenantId, userId, actorId } = opts;
  if (!Number.isInteger(userId) || userId === actorId) return false; // your own account: use a recovery code
  const [u] = await getDb()
    .select({ email: users.email, on: users.totpEnabledAt })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, userId)))
    .limit(1);
  if (!u?.on) return false;
  if (!opts.asPlatform && !(await resettableByOrg(tenantId)).has(userId)) return false;
  await resetTwoStep(userId);
  await destroyAllSessions(userId);
  await sendEmail(twoStepResetEmail({ to: u.email, byName: opts.actorName, link: `${await appBaseUrl()}/login` })).catch((err) => console.error("two-step reset email failed", err));
  return true;
}
