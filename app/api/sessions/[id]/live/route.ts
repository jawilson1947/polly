import { NextResponse } from "next/server";
import { getTenantContext } from "@/lib/auth/guards";
import { buildPublicState, computeResults, getSession } from "@/lib/sessions";
import { joinedCount } from "@/lib/participants";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessionQuestions } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/sessions/{id}/live: state, results and joined count for the facilitator console. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getTenantContext();
  if (!ctx) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await params;
  const session = await getSession(ctx.tenant.id, Number(id));
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const state = await buildPublicState(session);
  // ?q= picks a specific question of this session (used to review results after it ends).
  const qParam = Number(new URL(req.url).searchParams.get("q"));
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
  return NextResponse.json({ state, results, joined: await joinedCount(session.id) }, { headers: { "Cache-Control": "no-store" } });
}
