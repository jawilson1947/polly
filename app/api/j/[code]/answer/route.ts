import { NextResponse, type NextRequest } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { responses, sessionQuestions } from "@/db/schema";
import { getSessionByCode, isAcceptingAnswers, publishResults } from "@/lib/sessions";
import { currentParticipant, needsRegistration } from "@/lib/participants";
import { sameAnswer, validateAnswer } from "@/lib/answers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/j/{code}/answer  { questionId, yesNo? | optionId? | value? }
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

  const body = (await req.json().catch(() => ({}))) as { questionId?: unknown; yesNo?: unknown; optionId?: unknown; value?: unknown };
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
    { answerType: q.answerType, options: q.options, maxLength: q.settings?.maxLength, numericOnly: q.settings?.numericOnly },
    body,
  );
  if (!v.ok) return NextResponse.json({ error: v.error, code: "invalid" }, { status: 400 });

  const [existing] = await db
    .select()
    .from(responses)
    .where(and(eq(responses.participantId, participant.id), eq(responses.sessionQuestionId, q.id)))
    .limit(1);
  let changed = false;
  if (!existing) {
    try {
      await db.insert(responses).values({ sessionId: session.id, sessionQuestionId: q.id, participantId: participant.id, ...v.columns });
    } catch (err) {
      // A second tab answered at the same instant: treat this one as a change.
      if ((err as { cause?: { code?: string } })?.cause?.code !== "ER_DUP_ENTRY") throw err;
      await db
        .update(responses)
        .set({ ...v.columns, changeCount: sql`${responses.changeCount} + 1`, updatedAt: new Date() })
        .where(and(eq(responses.participantId, participant.id), eq(responses.sessionQuestionId, q.id)));
      changed = true;
    }
  } else if (!sameAnswer(existing, v.columns)) {
    await db
      .update(responses)
      .set({ ...v.columns, changeCount: sql`${responses.changeCount} + 1`, updatedAt: new Date() })
      .where(eq(responses.id, existing.id));
    changed = true;
  }

  await publishResults(session.id, q.id);
  return NextResponse.json({ ok: true, answer: v.answer, changed }, { headers: { "Cache-Control": "no-store" } });
}
