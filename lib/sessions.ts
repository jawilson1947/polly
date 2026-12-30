import "server-only";
import { sameTheme, type StageTheme } from "@/lib/themes";
import { and, asc, count, desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { polls, questionOptions, questions, responseChoices, responses, sessionQuestions, sessions } from "@/db/schema";
import { ablyRest } from "@/lib/realtime";
import { choiceResults, multiChoiceResults, typedResults, yesNoResults } from "@/lib/tally";
import { channels, EVENTS, type LiveResults, type PublicState } from "@/lib/live-types";
import { CODE_RE, isAcceptingAnswers, normalizeCode, randomCode } from "@/lib/session-rules";
import { isDeletable, mayDeleteSession } from "@/lib/session-delete";
import { isChoiceType, type TenantRole } from "@/lib/constants";
export { CODE_RE, isAcceptingAnswers, normalizeCode };

export type SessionRow = typeof sessions.$inferSelect;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type PollRow = typeof polls.$inferSelect;

/** Inserts a session and its question snapshot inside an existing transaction. */
async function insertSession(tx: Tx, tenantId: number, userId: number, poll: PollRow): Promise<number | "no_questions"> {
  const qs = await tx.select().from(questions).where(eq(questions.pollId, poll.id)).orderBy(asc(questions.position));
  if (qs.length === 0) return "no_questions";
  const opts = await tx
    .select()
    .from(questionOptions)
    .innerJoin(questions, eq(questions.id, questionOptions.questionId))
    .where(eq(questions.pollId, poll.id))
    .orderBy(asc(questionOptions.position));
  const [s] = await tx
    .insert(sessions)
    .values({
      tenantId,
      pollId: poll.id,
      joinCode: randomCode(),
      status: "lobby",
      registrationMode: poll.registrationMode,
      startedBy: userId,
      startedAt: new Date(),
    })
    .$returningId();
  await tx.insert(sessionQuestions).values(
    qs.map((q, i) => ({
      sessionId: s.id,
      questionId: q.id,
      position: i + 1,
      prompt: q.prompt,
      answerType: q.answerType,
      timerEnabled: q.timerEnabled,
      // Store the effective duration so a later change to the poll timer doesn't affect this run.
      timerSeconds: q.timerEnabled ? (q.timerSeconds ?? poll.responseTimerSeconds) : null,
      options:
        isChoiceType(q.answerType)
          ? opts.filter((o) => o.question_options.questionId === q.id).map((o) => ({ id: o.question_options.id, label: o.question_options.label }))
          : null,
      settings: q.settings,
    })),
  );
  return s.id;
}

const isDupKey = (err: unknown) =>
  (err as { cause?: { code?: string } })?.cause?.code === "ER_DUP_ENTRY" || (err as { code?: string })?.code === "ER_DUP_ENTRY";

/** Starts a session for a poll: copies its questions so later edits don't change this run. */
export async function startSession(tenantId: number, userId: number, pollId: number): Promise<number | "not_found" | "no_questions"> {
  const db = getDb();
  const [poll] = await db.select().from(polls).where(and(eq(polls.id, pollId), eq(polls.tenantId, tenantId))).limit(1);
  if (!poll) return "not_found";
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.transaction((tx) => insertSession(tx, tenantId, userId, poll));
    } catch (err) {
      if (isDupKey(err)) continue; // join-code collision: try another code
      throw err;
    }
  }
  throw new Error("Could not generate a unique join code.");
}

/** How long an unfinished session is reused when a slideshow starts again. */
export const REUSE_HOURS = 12;

/**
 * For the PowerPoint add-in: returns the poll's session that's still running (started in
 * the last 12 hours and not ended), or starts one. Every Polly slide in the deck calls this
 * when the slideshow starts; the row lock makes sure they all get the same session.
 */
export async function getOrStartSession(tenantId: number, userId: number, pollId: number): Promise<number | "not_found" | "no_questions"> {
  const db = getDb();
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const [poll] = await tx
          .select()
          .from(polls)
          .where(and(eq(polls.id, pollId), eq(polls.tenantId, tenantId)))
          .for("update")
          .limit(1);
        if (!poll) return "not_found" as const;
        const since = new Date(Date.now() - REUSE_HOURS * 3600_000);
        const [open] = await tx
          .select({ id: sessions.id })
          .from(sessions)
          .where(and(eq(sessions.pollId, poll.id), sql`${sessions.status} <> 'ended'`, gt(sessions.createdAt, since)))
          .orderBy(desc(sessions.id))
          .limit(1);
        if (open) return open.id;
        return insertSession(tx, tenantId, userId, poll);
      });
    } catch (err) {
      if (isDupKey(err)) continue;
      throw err;
    }
  }
  throw new Error("Could not generate a unique join code.");
}

/**
 * Saves the theme a PowerPoint deck uses, so the presenter view can match it.
 * The join-screen slide (`primary`) always sets it; other slides only fill it in when it's missing.
 */
export async function setSessionTheme(tenantId: number, sessionId: number, theme: StageTheme, primary: boolean): Promise<void> {
  const s = await getSession(tenantId, sessionId);
  if (!s || (!primary && s.theme) || sameTheme(s.theme ?? null, theme)) return;
  await getDb().update(sessions).set({ theme }).where(eq(sessions.id, s.id));
  await publishState({ ...s, theme });
}

export async function getSession(tenantId: number, sessionId: number): Promise<SessionRow | null> {
  const [s] = await getDb()
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.tenantId, tenantId)))
    .limit(1);
  return s ?? null;
}

export async function getSessionByCode(code: string): Promise<SessionRow | null> {
  const c = normalizeCode(code);
  if (!CODE_RE.test(c)) return null;
  const [s] = await getDb().select().from(sessions).where(eq(sessions.joinCode, c)).limit(1);
  return s ?? null;
}

export async function listSessionQuestions(sessionId: number) {
  return getDb().select().from(sessionQuestions).where(eq(sessionQuestions.sessionId, sessionId)).orderBy(asc(sessionQuestions.position));
}

/** The state every phone and screen sees. */
export async function buildPublicState(s: SessionRow): Promise<PublicState> {
  const db = getDb();
  const [poll] = await db.select({ name: polls.name }).from(polls).where(eq(polls.id, s.pollId)).limit(1);
  const now = new Date();
  let question: PublicState["question"] = null;
  if (s.currentSessionQuestionId && s.status === "live") {
    const [q] = await db.select().from(sessionQuestions).where(eq(sessionQuestions.id, s.currentSessionQuestionId)).limit(1);
    const [{ n }] = await db.select({ n: count() }).from(sessionQuestions).where(eq(sessionQuestions.sessionId, s.id));
    if (q) {
      question = {
        id: q.id,
        number: q.position,
        total: n,
        prompt: q.prompt,
        answerType: q.answerType,
        options: q.options ?? [],
        maxLength: q.settings?.maxLength ?? 100,
        numericOnly: q.settings?.numericOnly ?? false,
        maxPicks: q.settings?.maxPicks ?? null,
        timed: s.questionClosesAt !== null,
        closesAt: s.questionClosesAt?.getTime() ?? null,
        closed: !isAcceptingAnswers(s, now),
      };
    }
  }
  return {
    sessionId: s.id,
    code: s.joinCode,
    pollName: poll?.name ?? "Poll",
    status: s.status,
    registrationMode: s.registrationMode,
    theme: s.theme ?? null,
    serverNow: now.getTime(),
    question,
  };
}

// ---------------------------------------------------------------------------
// Facilitator controls (callers must already have checked the tenant)
// ---------------------------------------------------------------------------

export async function openQuestion(s: SessionRow, sessionQuestionId: number): Promise<boolean> {
  if (s.status === "ended") return false;
  const db = getDb();
  const [q] = await db
    .select()
    .from(sessionQuestions)
    .where(and(eq(sessionQuestions.id, sessionQuestionId), eq(sessionQuestions.sessionId, s.id)))
    .limit(1);
  if (!q) return false;
  const now = new Date();
  const closesAt = q.timerEnabled && q.timerSeconds ? new Date(now.getTime() + q.timerSeconds * 1000) : null;
  // Close whatever was open before.
  if (s.currentSessionQuestionId && !s.questionClosedAt && s.currentSessionQuestionId !== q.id) {
    await db.update(sessionQuestions).set({ closedAt: now }).where(eq(sessionQuestions.id, s.currentSessionQuestionId));
  }
  await db
    .update(sessions)
    .set({ status: "live", currentSessionQuestionId: q.id, questionOpenedAt: now, questionClosesAt: closesAt, questionClosedAt: null })
    .where(eq(sessions.id, s.id));
  await db.update(sessionQuestions).set({ openedAt: q.openedAt ?? now, closedAt: null }).where(eq(sessionQuestions.id, q.id));
  return true;
}

/** Adds time to the running question. Works only on a timed question that hasn't been closed. */
export async function addTime(s: SessionRow, seconds: number): Promise<boolean> {
  if (s.status !== "live" || !s.currentSessionQuestionId || s.questionClosedAt || !s.questionClosesAt) return false;
  const base = Math.max(s.questionClosesAt.getTime(), Date.now());
  await getDb()
    .update(sessions)
    .set({ questionClosesAt: new Date(base + seconds * 1000) })
    .where(and(eq(sessions.id, s.id), eq(sessions.currentSessionQuestionId, s.currentSessionQuestionId)));
  return true;
}

/**
 * Closes the current question. With `onlyIfExpired`, it closes only when the timer has
 * run out (used by the console when its countdown reaches zero).
 */
export async function closeQuestion(s: SessionRow, opts: { onlyIfExpired?: boolean } = {}): Promise<boolean> {
  if (!s.currentSessionQuestionId || s.questionClosedAt) return false;
  const now = new Date();
  if (opts.onlyIfExpired && (!s.questionClosesAt || s.questionClosesAt.getTime() > now.getTime())) return false;
  const db = getDb();
  await db.update(sessions).set({ questionClosedAt: now }).where(eq(sessions.id, s.id));
  await db.update(sessionQuestions).set({ closedAt: now }).where(eq(sessionQuestions.id, s.currentSessionQuestionId));
  return true;
}

export async function endSession(s: SessionRow): Promise<void> {
  const now = new Date();
  const db = getDb();
  if (s.currentSessionQuestionId && !s.questionClosedAt) {
    await db.update(sessionQuestions).set({ closedAt: now }).where(eq(sessionQuestions.id, s.currentSessionQuestionId));
  }
  await db
    .update(sessions)
    .set({ status: "ended", endedAt: now, questionClosedAt: s.questionClosedAt ?? (s.currentSessionQuestionId ? now : null) })
    .where(eq(sessions.id, s.id));
}

/** Null when the session has been deleted in the meantime. */
export async function reloadSession(sessionId: number): Promise<SessionRow | null> {
  const [s] = await getDb().select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  return s ?? null;
}

export type DeleteSessionResult = "deleted" | "not_found" | "not_allowed" | "is_live";

/**
 * Permanently deletes a session that isn't live. Its questions, participants and answers go with it
 * (foreign keys cascade). The DELETE repeats every rule, so nothing can change between the
 * check and the delete.
 */
export async function deleteSession(
  who: { tenantId: number; userId: number; role: TenantRole },
  sessionId: number,
): Promise<{ result: DeleteSessionResult; pollId: number | null }> {
  const s = Number.isInteger(sessionId) ? await getSession(who.tenantId, sessionId) : null;
  if (!s) return { result: "not_found", pollId: null };
  if (!mayDeleteSession(who.role, who.userId, s.startedBy)) return { result: "not_allowed", pollId: s.pollId };
  if (!isDeletable(s.status)) return { result: "is_live", pollId: s.pollId };
  const [res] = await getDb()
    .delete(sessions)
    .where(
      and(
        eq(sessions.id, s.id),
        eq(sessions.tenantId, who.tenantId),
        sql`${sessions.status} <> 'live'`,
        who.role === "admin" ? undefined : eq(sessions.startedBy, who.userId),
      ),
    );
  if (res.affectedRows !== 1) {
    // Someone started it, or deleted it, a moment ago.
    return { result: (await reloadSession(s.id)) ? "is_live" : "not_found", pollId: s.pollId };
  }
  // Phones and screens that were waiting are told it's over.
  if (s.status === "lobby") await publishState({ ...s, status: "ended" });
  return { result: "deleted", pollId: s.pollId };
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export async function computeResults(sessionQuestionId: number): Promise<LiveResults | null> {
  const db = getDb();
  const [q] = await db.select().from(sessionQuestions).where(eq(sessionQuestions.id, sessionQuestionId)).limit(1);
  if (!q) return null;
  const [{ total, changed }] = await db
    .select({ total: count(), changed: sql<number>`COALESCE(SUM(${responses.changeCount} > 0), 0)` })
    .from(responses)
    .where(eq(responses.sessionQuestionId, q.id));
  let rows;
  if (q.answerType === "yes_no") {
    const g = await db
      .select({ yesNo: responses.yesNo, n: count() })
      .from(responses)
      .where(eq(responses.sessionQuestionId, q.id))
      .groupBy(responses.yesNo);
    const yes = g.find((r) => r.yesNo === true)?.n ?? 0;
    const no = g.find((r) => r.yesNo === false)?.n ?? 0;
    rows = yesNoResults(yes, no);
  } else if (q.answerType === "value_choice") {
    const g = await db
      .select({ optionId: responses.optionId, n: count() })
      .from(responses)
      .where(eq(responses.sessionQuestionId, q.id))
      .groupBy(responses.optionId);
    rows = choiceResults(q.options ?? [], new Map(g.filter((r) => r.optionId !== null).map((r) => [r.optionId as number, r.n])));
  } else if (q.answerType === "value_multi") {
    const g = await db
      .select({ optionId: responseChoices.optionId, n: count() })
      .from(responseChoices)
      .where(eq(responseChoices.sessionQuestionId, q.id))
      .groupBy(responseChoices.optionId);
    rows = multiChoiceResults(q.options ?? [], new Map(g.map((r) => [r.optionId, r.n])), total);
  } else {
    const g = await db
      .select({ key: responses.valueNormalized, label: sql<string>`MIN(${responses.valueRaw})`, n: count() })
      .from(responses)
      .where(and(eq(responses.sessionQuestionId, q.id), gt(responses.valueNormalized, "")))
      .groupBy(responses.valueNormalized)
      .orderBy(desc(count()));
    rows = typedResults(new Map(g.map((r) => [r.key as string, { label: r.label, count: r.n }])));
  }
  return { sessionQuestionId: q.id, answerType: q.answerType, total, changed: Number(changed), rows };
}

// ---------------------------------------------------------------------------
// Real-time publishing (no-ops when Ably isn't configured)
// ---------------------------------------------------------------------------

export async function publishState(s: SessionRow): Promise<PublicState> {
  const state = await buildPublicState(s);
  const ably = ablyRest();
  if (ably) {
    await ably.channels
      .get(channels.state(s.id))
      .publish(EVENTS.state, state)
      .catch((err) => console.error("ably publish state failed", err));
  }
  return state;
}

export async function publishResults(sessionId: number, sessionQuestionId: number): Promise<LiveResults | null> {
  const results = await computeResults(sessionQuestionId);
  const ably = ablyRest();
  if (ably && results) {
    await ably.channels
      .get(channels.results(sessionId))
      .publish(EVENTS.results, results)
      .catch((err) => console.error("ably publish results failed", err));
  }
  return results;
}
