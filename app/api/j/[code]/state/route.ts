import { NextResponse } from "next/server";
import { buildPublicState, getSessionByCode } from "@/lib/sessions";
import { currentParticipant, myAnswer } from "@/lib/participants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/j/{code}/state: current state plus this device's answer (used after reconnects). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const session = await getSessionByCode(code);
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const state = await buildPublicState(session);
  const p = await currentParticipant(session.id);
  const answer = p && state.question ? await myAnswer(p.id, state.question.id) : null;
  return NextResponse.json({ state, answer }, { headers: { "Cache-Control": "no-store" } });
}
