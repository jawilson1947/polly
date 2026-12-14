"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, ne } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { normalizeEmail } from "@/lib/auth/crypto";
import { issueToken } from "@/lib/auth/tokens";
import { destroyAllSessions } from "@/lib/auth/session";
import { resetTwoStep } from "@/lib/auth/mfa";
import { platformAdminEmail, sendEmail } from "@/lib/email";
import { appBaseUrl } from "@/lib/urls";
import type { FormState } from "@/components/forms";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addPlatformAdminAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePlatformAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const name = String(formData.get("name") ?? "").trim().slice(0, 200) || null;
  const fields = { email, name: name ?? "" };
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address.", fields };
  const db = getDb();
  let [user] = await db.select({ id: users.id, isPlatformAdmin: users.isPlatformAdmin, passwordHash: users.passwordHash }).from(users).where(eq(users.email, email)).limit(1);
  if (user?.isPlatformAdmin) return { error: "That person is already a platform admin.", fields };
  if (user) {
    await db.update(users).set({ isPlatformAdmin: true }).where(eq(users.id, user.id));
  } else {
    const [ins] = await db.insert(users).values({ email, name, isPlatformAdmin: true }).$returningId();
    user = { id: ins.id, isPlatformAdmin: true, passwordHash: null };
  }
  try {
    const base = await appBaseUrl();
    const link = user.passwordHash ? `${base}/login` : `${base}/accept-invite?token=${encodeURIComponent(await issueToken(user.id, "invite"))}`;
    await sendEmail(platformAdminEmail({ to: email, inviterName: me.name ?? me.email, link, hasPassword: !!user.passwordHash }));
  } catch (err) {
    console.error("addPlatformAdmin: email failed", err);
    revalidatePath("/platform/admins");
    return { error: "Access was granted, but the email couldn't be sent. Use Resend invitation." };
  }
  revalidatePath("/platform/admins");
  return { message: `${email} is now a platform admin. An email is on its way.` };
}

async function otherAdminCount(excludeId: number): Promise<number> {
  const [r] = await getDb().select({ n: count() }).from(users).where(and(eq(users.isPlatformAdmin, true), ne(users.id, excludeId)));
  return r?.n ?? 0;
}

export async function revokePlatformAdminAction(formData: FormData): Promise<void> {
  const me = await requirePlatformAdmin();
  const userId = Number(formData.get("userId"));
  if (userId === me.id) return; // can't remove yourself
  if ((await otherAdminCount(userId)) < 1) return; // always keep at least one
  await getDb().update(users).set({ isPlatformAdmin: false }).where(eq(users.id, userId));
  await destroyAllSessions(userId); // sign them out so the change takes effect now
  revalidatePath("/platform/admins");
}

export async function resetAdminTwoStepAction(formData: FormData): Promise<void> {
  const me = await requirePlatformAdmin();
  const userId = Number(formData.get("userId"));
  if (userId === me.id) return; // use your recovery codes or the command line for your own account
  await resetTwoStep(userId);
  await destroyAllSessions(userId); // they set it up again at their next sign-in
  revalidatePath("/platform/admins");
}

export async function resendPlatformInviteAction(formData: FormData): Promise<void> {
  const me = await requirePlatformAdmin();
  const userId = Number(formData.get("userId"));
  const [u] = await getDb().select().from(users).where(and(eq(users.id, userId), eq(users.isPlatformAdmin, true))).limit(1);
  if (!u || u.passwordHash) return;
  const link = `${await appBaseUrl()}/accept-invite?token=${encodeURIComponent(await issueToken(u.id, "invite"))}`;
  await sendEmail(platformAdminEmail({ to: u.email, inviterName: me.name ?? me.email, link, hasPassword: false }));
  revalidatePath("/platform/admins");
}
