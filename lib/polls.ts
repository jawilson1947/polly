import "server-only";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { participants, polls, questionOptions, questions, sessions, users } from "@/db/schema";
import { effectiveMaxPicks, type PollInput } from "@/lib/poll-input";
import { isChoiceType } from "@/lib/constants";

export async function listPolls(tenantId: number) {
  const db = getDb();
  const rows = await db
    .select({
      id: polls.id,
      name: polls.name,
      responseTimerSeconds: polls.responseTimerSeconds,
      updatedAt: polls.updatedAt,
      createdByName: users.name,
      createdByEmail: users.email,
    })
    .from(polls)
    .leftJoin(users, eq(users.id, polls.createdBy))
    .where(eq(polls.tenantId, tenantId))
    .orderBy(desc(polls.updatedAt));
  if (rows.length === 0) return [];
  const counts = await db
    .select({ pollId: questions.pollId, n: count() })
    .from(questions)
    .where(inArray(questions.pollId, rows.map((r) => r.id)))
    .groupBy(questions.pollId);
  const byPoll = new Map(counts.map((c) => [c.pollId, c.n]));
  return rows.map((r) => ({ ...r, questionCount: byPoll.get(r.id) ?? 0 }));
}

/** Loads a poll with its questions and options, scoped to the tenant. */
export async function loadPoll(tenantId: number, pollId: number): Promise<(PollInput & { id: number }) | null> {
  const db = getDb();
  const [poll] = await db
    .select()
    .from(polls)
    .where(and(eq(polls.id, pollId), eq(polls.tenantId, tenantId)))
    .limit(1);
  if (!poll) return null;
  const qs = await db.select().from(questions).where(eq(questions.pollId, poll.id)).orderBy(asc(questions.position));
  const opts = qs.length
    ? await db
        .select()
        .from(questionOptions)
        .where(inArray(questionOptions.questionId, qs.map((q) => q.id)))
        .orderBy(asc(questionOptions.position))
    : [];
  return {
    id: poll.id,
    name: poll.name,
    responseTimerSeconds: poll.responseTimerSeconds,
    registrationMode: poll.registrationMode,
    questions: qs.map((q) => ({
      prompt: q.prompt,
      answerType: q.answerType,
      timerEnabled: q.timerEnabled,
      timerSeconds: q.timerSeconds,
      maxLength: q.settings?.maxLength ?? 100,
      numericOnly: q.settings?.numericOnly ?? false,
      maxPicks: q.settings?.maxPicks ?? null,
      options: opts.filter((o) => o.questionId === q.id).map((o) => ({ label: o.label })),
    })),
  };
}

/**
 * Creates or updates a poll and replaces its questions in one transaction.
 * Running and past sessions keep their own snapshot, so replacing is safe.
 */
export async function savePoll(opts: {
  tenantId: number;
  userId: number;
  pollId: number | null;
  input: PollInput;
}): Promise<number | null> {
  const { tenantId, userId, input } = opts;
  return getDb().transaction(async (tx) => {
    let pollId = opts.pollId;
    if (pollId === null) {
      const [ins] = await tx
        .insert(polls)
        .values({
          tenantId,
          name: input.name,
          responseTimerSeconds: input.responseTimerSeconds,
          registrationMode: input.registrationMode,
          createdBy: userId,
        })
        .$returningId();
      pollId = ins.id;
    } else {
      const [res] = await tx
        .update(polls)
        .set({
          name: input.name,
          responseTimerSeconds: input.responseTimerSeconds,
          registrationMode: input.registrationMode,
          updatedAt: new Date(),
        })
        .where(and(eq(polls.id, pollId), eq(polls.tenantId, tenantId)));
      if (res.affectedRows !== 1) return null; // not this tenant's poll
      await tx.delete(questions).where(eq(questions.pollId, pollId)); // options cascade
    }
    for (const [i, q] of input.questions.entries()) {
      const [qi] = await tx
        .insert(questions)
        .values({
          pollId,
          position: i + 1,
          prompt: q.prompt,
          answerType: q.answerType,
          timerEnabled: q.timerEnabled,
          timerSeconds: q.timerEnabled ? q.timerSeconds : null,
          settings:
            q.answerType === "value_text"
              ? { maxLength: q.maxLength, numericOnly: q.numericOnly }
              : effectiveMaxPicks(q) !== null
                ? { maxPicks: effectiveMaxPicks(q)! }
                : null,
        })
        .$returningId();
      if (isChoiceType(q.answerType) && q.options.length) {
        await tx
          .insert(questionOptions)
          .values(q.options.map((o, j) => ({ questionId: qi.id, position: j + 1, label: o.label })));
      }
    }
    return pollId;
  });
}

/** Deletes a poll unless it still has sessions (delete those first). */
export async function deletePoll(tenantId: number, pollId: number): Promise<"deleted" | "has_sessions" | "not_found"> {
  const db = getDb();
  const [used] = await db.select({ n: count() }).from(sessions).where(eq(sessions.pollId, pollId));
  if ((used?.n ?? 0) > 0) return "has_sessions";
  const [res] = await db.delete(polls).where(and(eq(polls.id, pollId), eq(polls.tenantId, tenantId)));
  return res.affectedRows === 1 ? "deleted" : "not_found";
}

/** How many sessions the poll page lists before "Show all". */
export const RECENT_SESSIONS = 20;

/** Sessions of a poll, newest first, with how many devices joined. `total` counts them all. */
export async function listPollSessions(tenantId: number, pollId: number, opts: { all?: boolean } = {}) {
  const db = getDb();
  const where = and(eq(sessions.tenantId, tenantId), eq(sessions.pollId, pollId));
  const query = db
    .select({
      id: sessions.id,
      joinCode: sessions.joinCode,
      status: sessions.status,
      registrationMode: sessions.registrationMode,
      startedBy: sessions.startedBy,
      startedAt: sessions.startedAt,
      endedAt: sessions.endedAt,
    })
    .from(sessions)
    .where(where)
    .orderBy(desc(sessions.id));
  const rows = await (opts.all ? query : query.limit(RECENT_SESSIONS));
  if (rows.length === 0) return { sessions: [], total: 0 };
  const [{ total }] = await db.select({ total: count() }).from(sessions).where(where);
  const joined = await db
    .select({ sessionId: participants.sessionId, n: count() })
    .from(participants)
    .where(inArray(participants.sessionId, rows.map((r) => r.id)))
    .groupBy(participants.sessionId);
  const byId = new Map(joined.map((j) => [j.sessionId, j.n]));
  return { sessions: rows.map((r) => ({ ...r, joined: byId.get(r.id) ?? 0 })), total };
}
