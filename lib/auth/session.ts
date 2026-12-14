import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users, userSessions } from "@/db/schema";
import { randomToken, sha256 } from "@/lib/auth/crypto";

export const SESSION_COOKIE = "polly_session";
const SESSION_DAYS = 14;

export type CurrentUser = {
  id: number;
  email: string;
  name: string | null;
  isPlatformAdmin: boolean;
  /** Two-step sign-in is turned on for this account. */
  totpEnabled: boolean;
};

/** Starts a signed-in session for the user and sets the cookie. */
export async function createSession(userId: number): Promise<void> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const h = await headers();
  const db = getDb();
  await db.insert(userSessions).values({
    id: sha256(token),
    userId,
    expiresAt,
    ip: (h.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 45) || null,
    userAgent: (h.get("user-agent") ?? "").slice(0, 400) || null,
  });
  // Opportunistic cleanup of this user's expired sessions.
  await db.delete(userSessions).where(and(eq(userSessions.userId, userId), lt(userSessions.expiresAt, new Date())));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await getDb()
    .select({ id: users.id, email: users.email, name: users.name, isPlatformAdmin: users.isPlatformAdmin, totpEnabledAt: users.totpEnabledAt })
    .from(userSessions)
    .innerJoin(users, eq(users.id, userSessions.userId))
    .where(and(eq(userSessions.id, sha256(token)), gt(userSessions.expiresAt, new Date())))
    .limit(1);
  const r = rows[0];
  return r ? { id: r.id, email: r.email, name: r.name, isPlatformAdmin: r.isPlatformAdmin, totpEnabled: r.totpEnabledAt !== null } : null;
});

/** Signs out this browser. */
export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await getDb().delete(userSessions).where(eq(userSessions.id, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

/** Signs the user out everywhere (used after a password reset). */
export async function destroyAllSessions(userId: number): Promise<void> {
  await getDb().delete(userSessions).where(eq(userSessions.userId, userId));
}
