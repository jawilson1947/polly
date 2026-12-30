import "server-only";
import { and, desc, eq, gt, isNull, ne, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { polls, sessions } from "@/db/schema";
import { CODE_RE, normalizeCode, randomCode } from "@/lib/session-rules";
import { REUSE_HOURS } from "@/lib/sessions";

/**
 * A poll's permanent link, /p/{code}. Unlike a session's join code, it lasts as long as the
 * poll does, so it can be emailed or printed before the event.
 */
export async function getInviteCode(tenantId: number, pollId: number): Promise<string | null> {
  const db = getDb();
  const mine = and(eq(polls.id, pollId), eq(polls.tenantId, tenantId));
  for (let attempt = 0; attempt < 5; attempt++) {
    const [poll] = await db.select({ code: polls.inviteCode, updatedAt: polls.updatedAt }).from(polls).where(mine).limit(1);
    if (!poll) return null;
    if (poll.code) return poll.code;
    try {
      // Only fills an empty code, so two people opening the page together get the same one.
      await db.update(polls).set({ inviteCode: randomCode(), updatedAt: poll.updatedAt }).where(and(mine, isNull(polls.inviteCode)));
    } catch (err) {
      const code = (err as { cause?: { code?: string } })?.cause?.code ?? (err as { code?: string })?.code;
      if (code !== "ER_DUP_ENTRY") throw err; // another poll has this code: try again
    }
  }
  throw new Error("Could not generate a unique invite code.");
}

/** The poll an invite code belongs to, and the join code of the session to send people to, if one is running. */
export async function findInvite(raw: string): Promise<{ code: string; pollName: string; joinCode: string | null } | null> {
  const code = normalizeCode(raw);
  if (!CODE_RE.test(code)) return null;
  const db = getDb();
  const [poll] = await db.select({ id: polls.id, name: polls.name }).from(polls).where(eq(polls.inviteCode, code)).limit(1);
  if (!poll) return null;
  // The same rule the slideshow uses to pick a session, so both end up in the same one. A session
  // that was set up earlier also counts once it has been used recently. Older ones were left open by mistake.
  const since = new Date(Date.now() - REUSE_HOURS * 3600_000);
  const [open] = await db
    .select({ joinCode: sessions.joinCode })
    .from(sessions)
    .where(and(eq(sessions.pollId, poll.id), ne(sessions.status, "ended"), or(gt(sessions.createdAt, since), gt(sessions.questionOpenedAt, since))))
    .orderBy(desc(sessions.id))
    .limit(1);
  return { code, pollName: poll.name, joinCode: open?.joinCode ?? null };
}
