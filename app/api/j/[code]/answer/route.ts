import { NextResponse, type NextRequest } from "next/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { responseChoices, responses, sessionQuestions } from "@/db/schema";
import { getSessionByCode, isAcceptingAnswers, publishResults } from "@/lib/sessions";
import { currentParticipant, needsRegistration } from "@/lib/participants";
import { sameAnswer, sameChoices, validateAnswer } from "@/lib/answers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/j/{code}/answer  { questionId, yesNo? | optionId? | optionIds? | value? }
 * Saves this device's answer. Answering again while the question is open replaces it.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const session = await getSessionByCode(code);
  if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });
  const participant = await currentParticipant(session.id);
  if (!participant) return NextResponse.json({ error: "Join the session first.", code: "not_joined" }, { status: 401 });
  if (needsRegistration(session.registrationMode, participant)) {
    return NextResponse.json({ error: "Enter your details first.", code: "needs_registration" }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as { questionId?: unknown; yesNo?: unknown; optionId?: unknown; optionIds?: unknown; value?: unknown };
  const questionId = Number(body.questionId);
  if (session.currentSessionQuestionId !== questionId) {
    return NextResponse.json({ error: "That question isn't open anymore.", code: "not_current" }, { status: 409 });
  }
  if (!isAcceptingAnswers(session)) {
    return NextResponse.json({ error: "Time's up. Answers are closed for this question.", code: "closed" }, { status: 409 });
  }

  const db = getDb();
  const [q] = await db.select().from(sessionQuestions).where(eq(sessionQuestions.id, questionId)).limit(1);
  if (!q) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  const v = validateAnswer(
    {
      answerType: q.answerType,
      options: q.options,
      maxLength: q.settings?.maxLength,
      numericOnly: q.settings?.numericOnly,
      maxPicks: q.settings?.maxPicks,
    },
    body,
  );
  if (!v.ok) return NextResponse.json({ error: v.error, code: "invalid" }, { status: 400 });

  const multi = q.answerType === "value_multi";
  const where = and(eq(responses.participantId, participant.id), eq(responses.sessionQuestionId, q.id));
  const changed = await db.transaction(async (tx) => {
    // Lock this person's row (if any) so two quick taps can't interleave. A missing row
    // isn't locked: that would take a gap lock, and two first answers could deadlock.
    const [found] = await tx.select({ id: responses.id }).from(responses).where(where).limit(1);
    const [existing] = found ? await tx.select().from(responses).where(eq(responses.id, found.id)).for("update") : [];
    let responseId: number;
    let changed = false;
    if (!existing) {
      try {
        const [r] = await tx
          .insert(responses)
          .values({ sessionId: session.id, sessionQuestionId: q.id, participantId: participant.id, ...v.columns })
          .$returningId();
        responseId = r.id;
      } catch (err) {
        // A second tab answered at the same instant: treat this one as a change.
        if ((err as { cause?: { code?: string } })?.cause?.code !== "ER_DUP_ENTRY") throw err;
        await tx
          .update(responses)
          .set({ ...v.columns, changeCount: sql`${responses.changeCount} + 1`, updatedAt: new Date() })
          .where(where);
        const [r] = await tx.select({ id: responses.id }).from(responses).where(where).limit(1);
        responseId = r.id;
        changed = true;
      }
    } else {
      responseId = existing.id;
      let same = sameAnswer(existing, v.columns);
      if (same && multi) {
        const prev = await tx
          .select({ optionId: responseChoices.optionId })
          .from(responseChoices)
          .where(eq(responseChoices.responseId, existing.id))
          .orderBy(asc(responseChoices.optionId));
        same = sameChoices(prev.map((c) => c.optionId), v.choices);
      }
      if (!same) {
        await tx
          .update(responses)
          .set({ ...v.columns, changeCount: sql`${responses.changeCount} + 1`, updatedAt: new Date() })
          .where(eq(responses.id, existing.id));
        changed = true;
      }
    }
    if (multi && (!existing || changed)) {
      // Replace this person's picks with the new set.
      await tx.delete(responseChoices).where(eq(responseChoices.responseId, responseId));
      await tx
        .insert(responseChoices)
        .values(v.choices.map((optionId) => ({ responseId, sessionQuestionId: q.id, optionId })))
        .onDuplicateKeyUpdate({ set: { optionId: sql`${responseChoices.optionId}` } });
    }
    return changed;
  });

  await publishResults(session.id, q.id);
  return NextResponse.json({ ok: true, answer: v.answer, changed }, { headers: { "Cache-Control": "no-store" } });
}
