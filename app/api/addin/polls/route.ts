import { NextResponse } from "next/server";
import { apiTenant } from "@/lib/api-auth";
import { listPolls } from "@/lib/polls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/addin/polls: the organization's polls, for the slide setup panel. */
export async function GET() {
  const { ctx, error } = await apiTenant();
  if (error) return error;
  const polls = await listPolls(ctx.tenant.id);
  return NextResponse.json(
    { polls: polls.map((p) => ({ id: p.id, name: p.name, questionCount: p.questionCount })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
