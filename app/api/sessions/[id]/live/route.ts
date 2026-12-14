import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessionQuestions } from "@/db/schema";
import { apiTenant } from "@/lib/api-auth";
import { buildPublicState, computeResults, getSession, listSessionQuestions } from "@/lib/sessions";
import { joinedCount } from "@/lib/participants";
import { appBaseUrl } from "@/lib/urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/sessions/{id}/live: state, results and joined count (console, presenter, add-in).
 * ?q=<session question id> picks a specific question's results; ?full=1 adds the question list and join URL.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await apiTenant();
  if (error) return error;
  const { id } = await params;
  const session = await getSession(ctx.tenant.id, Number(id));
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const url = new URL(req.url);
  const state = await buildPublicState(session);

  const qParam = Number(url.searchParams.get("q"));
  let resultsFor = session.currentSessionQuestionId;
  if (Number.isInteger(qParam) && qParam > 0) {
    const [sq] = await getDb()
      .select({ id: sessionQuestions.id })
      .from(sessionQuestions)
      .where(and(eq(sessionQuestions.id, qParam), eq(sessionQuestions.sessionId, session.id)))
      .limit(1);
    resultsFor = sq?.id ?? null;
  }
  const results = resultsFor ? await computeResults(resultsFor) : null;

  const extra = url.searchParams.get("full")
    ? {
        joinUrl: `${await appBaseUrl()}/j/${session.joinCode}`,
        questions: (await listSessionQuestions(session.id)).map((q) => ({
          id: q.id,
          number: q.position,
          prompt: q.prompt,
          answerType: q.answerType,
          timerSeconds: q.timerEnabled ? q.timerSeconds : null,
        })),
      }
    : {};
  return NextResponse.json({ state, results, joined: await joinedCount(session.id), ...extra }, { headers: { "Cache-Control": "no-store" } });
}
