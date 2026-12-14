import { NextResponse } from "next/server";
import { apiTenant } from "@/lib/api-auth";
import { loadPoll } from "@/lib/polls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/addin/polls/{id}: a poll's questions, so each slide can be tied to one. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await apiTenant();
  if (error) return error;
  const { id } = await params;
  const poll = await loadPoll(ctx.tenant.id, Number(id));
  if (!poll) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(
    {
      id: poll.id,
      name: poll.name,
      questions: poll.questions.map((q, i) => ({ number: i + 1, prompt: q.prompt, answerType: q.answerType })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
