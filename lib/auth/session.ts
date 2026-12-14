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

/**
 * Starts a signed-in session for the user and sets the cookie. With `{ cookie: false }`
 * it returns the token instead (used by the PowerPoint add-in, which sends it as a
 * Bearer token because cookies are often blocked inside PowerPoint for the web).
 */
export async function createSession(userId: number, opts: { cookie?: boolean } = {}): Promise<string> {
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
  if (opts.cookie !== false) {
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });
  }
  return token;
}

/** The session token for this request: the Bearer header (add-in) or the cookie (browser). */
async function requestToken(): Promise<string | null> {
  const auth = (await headers()).get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim() || null;
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await requestToken();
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

/** Signs out this browser (or the add-in, when called with its Bearer token). */
export async function destroySession(): Promise<void> {
  const token = await requestToken();
  if (token) await getDb().delete(userSessions).where(eq(userSessions.id, sha256(token)));
  (await cookies()).delete(SESSION_COOKIE);
}

/** Signs the user out everywhere (used after a password reset). */
export async function destroyAllSessions(userId: number): Promise<void> {
  await getDb().delete(userSessions).where(eq(userSessions.userId, userId));
}
