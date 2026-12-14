import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { authTokens } from "@/db/schema";
import { randomToken, sha256 } from "@/lib/auth/crypto";

type Purpose = "invite" | "password_reset";

const TTL_MS: Record<Purpose, number> = {
  invite: 7 * 24 * 60 * 60 * 1000, // 7 days
  password_reset: 60 * 60 * 1000, // 1 hour
};

/** Creates a one-time token and returns the raw value to put in the emailed link. */
export async function issueToken(userId: number, purpose: Purpose): Promise<string> {
  const db = getDb();
  // Only the newest link of each kind works.
  await db
    .delete(authTokens)
    .where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
  const token = randomToken();
  await db.insert(authTokens).values({
    userId,
    purpose,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + TTL_MS[purpose]),
  });
  return token;
}

/** Looks up a valid, unused token without consuming it. Returns the user id or null. */
export async function peekToken(token: string, purpose: Purpose): Promise<number | null> {
  if (!token) return null;
  const rows = await getDb()
    .select({ userId: authTokens.userId })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, sha256(token)),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return rows[0]?.userId ?? null;
}

/** Marks a token used. Returns the user id, or null if it was invalid, expired or already used. */
export async function consumeToken(token: string, purpose: Purpose): Promise<number | null> {
  const userId = await peekToken(token, purpose);
  if (userId === null) return null;
  const [result] = await getDb()
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(authTokens.tokenHash, sha256(token)), isNull(authTokens.usedAt)));
  return result.affectedRows === 1 ? userId : null;
}
