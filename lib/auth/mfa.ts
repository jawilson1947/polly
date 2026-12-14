import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/db/schema";
import { open, seal } from "@/lib/auth/secret-box";
import { generateTotpSecret, verifyTotp } from "@/lib/auth/totp";
import { generateRecoveryCodes, useRecoveryCode } from "@/lib/auth/recovery";

// After the password is accepted, accounts with two-step sign-in get a short-lived,
// signed "pending" cookie instead of a session; the code step turns it into a session.
export const MFA_COOKIE = "polly_mfa";
const PENDING_MINUTES = 10;

function sign(payload: string): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) throw new Error("APP_SECRET is missing or shorter than 32 characters.");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function setPendingMfa(userId: number, next: string | null): Promise<void> {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + PENDING_MINUTES * 60_000, next })).toString("base64url");
  (await cookies()).set(MFA_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PENDING_MINUTES * 60,
  });
}

export async function readPendingMfa(): Promise<{ uid: number; next: string | null } | null> {
  const raw = (await cookies()).get(MFA_COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.uid !== "number" || typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return { uid: data.uid, next: typeof data.next === "string" ? data.next : null };
  } catch {
    return null;
  }
}

export async function clearPendingMfa(): Promise<void> {
  (await cookies()).delete(MFA_COOKIE);
}

type MfaUser = Pick<typeof users.$inferSelect, "id" | "totpSecretEnc" | "totpEnabledAt" | "totpLastStep" | "recoveryCodes">;

/**
 * Checks a code from the authenticator app, or a recovery code. Updates the replay
 * guard / remaining recovery codes. Returns how it matched, or null.
 */
export async function checkSecondFactor(user: MfaUser, code: string): Promise<"totp" | "recovery" | null> {
  if (!user.totpSecretEnc || !user.totpEnabledAt) return null;
  const db = getDb();
  const step = verifyTotp(open(user.totpSecretEnc), code, user.totpLastStep);
  if (step !== null) {
    await db.update(users).set({ totpLastStep: step }).where(eq(users.id, user.id));
    return "totp";
  }
  const remaining = useRecoveryCode(user.recoveryCodes, code);
  if (remaining) {
    await db.update(users).set({ recoveryCodes: remaining }).where(eq(users.id, user.id));
    return "recovery";
  }
  return null;
}

/** Starts (or restarts) setup: stores a new, not-yet-active secret and returns it. */
export async function beginTotpSetup(userId: number): Promise<string> {
  const secret = generateTotpSecret();
  await getDb().update(users).set({ totpSecretEnc: seal(secret), totpEnabledAt: null, totpLastStep: null }).where(eq(users.id, userId));
  return secret;
}

export async function pendingSetupSecret(userId: number): Promise<string | null> {
  const [u] = await getDb().select({ enc: users.totpSecretEnc, on: users.totpEnabledAt }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u?.enc || u.on) return null;
  try {
    return open(u.enc);
  } catch {
    return null;
  }
}

/** Confirms setup with a first code; turns two-step on and returns fresh recovery codes. */
export async function confirmTotpSetup(userId: number, code: string): Promise<string[] | null> {
  const secret = await pendingSetupSecret(userId);
  if (!secret) return null;
  const step = verifyTotp(secret, code, null);
  if (step === null) return null;
  const { codes, hashes } = generateRecoveryCodes();
  await getDb().update(users).set({ totpEnabledAt: new Date(), totpLastStep: step, recoveryCodes: hashes }).where(eq(users.id, userId));
  return codes;
}

/** Turns two-step off (used when an admin resets another admin who lost their phone). */
export async function resetTwoStep(userId: number): Promise<void> {
  await getDb().update(users).set({ totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null }).where(eq(users.id, userId));
}
