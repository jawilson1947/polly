"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/db/schema";
import { normalizeEmail } from "@/lib/auth/crypto";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { createSession, destroyAllSessions, destroySession } from "@/lib/auth/session";
import { consumeToken, issueToken } from "@/lib/auth/tokens";
import { resetEmail, sendEmail } from "@/lib/email";
import { appBaseUrl } from "@/lib/urls";
import { checkSecondFactor, clearPendingMfa, readPendingMfa, setPendingMfa } from "@/lib/auth/mfa";
import type { FormState } from "@/components/forms";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const GENERIC_LOGIN_ERROR = "The email or password is incorrect.";

// Verifying against a dummy hash when the email is unknown keeps response times
// similar, so the form doesn't reveal which emails have accounts.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("polly-dummy-password-for-timing"));

/** Only allow redirects to paths inside the app. */
function safeNext(next: FormDataEntryValue | null): string | null {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : null;
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const fields = { email };
  if (!email || !password) return { error: "Enter your email and password.", fields };

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !user.passwordHash) {
    await verifyPassword(await getDummyHash(), password);
    return { error: GENERIC_LOGIN_ERROR, fields };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes, or reset your password.`, fields };
  }
  if (!(await verifyPassword(user.passwordHash, password))) {
    const failed = user.failedLoginCount + 1;
    const lock = failed >= MAX_FAILED;
    await db
      .update(users)
      .set({
        failedLoginCount: lock ? 0 : failed,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      })
      .where(eq(users.id, user.id));
    return { error: lock ? `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes, or reset your password.` : GENERIC_LOGIN_ERROR, fields };
  }

  await db.update(users).set({ failedLoginCount: 0, lockedUntil: null }).where(eq(users.id, user.id));
  const next = safeNext(formData.get("next"));
  if (user.totpEnabledAt) {
    // Password is right; now ask for the code from the authenticator app.
    await setPendingMfa(user.id, next);
    redirect("/login/verify");
  }
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await createSession(user.id);
  redirect(next ?? (user.isPlatformAdmin ? "/platform" : "/admin"));
}

export async function verifySecondFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const pending = await readPendingMfa();
  if (!pending) return { error: "Your sign-in timed out. Start again with your email and password." };
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, pending.uid)).limit(1);
  if (!user) return { error: "Your sign-in timed out. Start again with your email and password." };
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await clearPendingMfa();
    return { error: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` };
  }
  const code = String(formData.get("code") ?? "").trim();
  const how = code ? await checkSecondFactor(user, code) : null;
  if (!how) {
    const failed = user.failedLoginCount + 1;
    const lock = failed >= MAX_FAILED;
    await db
      .update(users)
      .set({ failedLoginCount: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null })
      .where(eq(users.id, user.id));
    if (lock) {
      await clearPendingMfa();
      return { error: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` };
    }
    return { error: "That code isn't right. Check your authenticator app and try again." };
  }
  await db.update(users).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await clearPendingMfa();
  await createSession(user.id);
  redirect(pending.next ?? (user.isPlatformAdmin ? "/platform" : "/admin"));
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const done: FormState = { message: "If that email has a Polly account, a reset link is on its way. Check your inbox." };
  if (!email) return { error: "Enter your email address." };
  const [user] = await getDb().select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (user) {
    try {
      const token = await issueToken(user.id, "password_reset");
      const link = `${await appBaseUrl()}/reset-password?token=${encodeURIComponent(token)}`;
      await sendEmail(resetEmail({ to: email, link }));
    } catch (err) {
      console.error("forgot-password: could not send reset email", err);
      return { error: "We couldn't send the email right now. Please try again in a few minutes." };
    }
  }
  return done;
}

async function setPasswordFromToken(
  formData: FormData,
  purpose: "invite" | "password_reset",
): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const fields = { name };
  const problem = passwordProblem(password, confirm);
  if (problem) return { error: problem, fields };
  if (purpose === "invite" && !name) return { error: "Enter your name.", fields };

  const userId = await consumeToken(token, purpose);
  if (userId === null) {
    return { error: "This link has expired or was already used. Ask for a new one." };
  }
  const db = getDb();
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(password),
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      ...(purpose === "invite" ? { name: name.slice(0, 200) } : {}),
    })
    .where(eq(users.id, userId));
  await destroyAllSessions(userId);
  const [u] = await db
    .select({ isPlatformAdmin: users.isPlatformAdmin, totpEnabledAt: users.totpEnabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (u?.totpEnabledAt) {
    // A new password doesn't skip the second step.
    await setPendingMfa(userId, null);
    redirect("/login/verify");
  }
  await createSession(userId);
  redirect(u?.isPlatformAdmin ? "/platform" : "/admin");
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return setPasswordFromToken(formData, "password_reset");
}

export async function acceptInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return setPasswordFromToken(formData, "invite");
}
