import { NextResponse } from "next/server";
import { apiTenant } from "@/lib/api-auth";
import { getOrStartSession } from "@/lib/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/addin/polls/{id}/session: the poll's running session, started if needed (slideshow start). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await apiTenant();
  if (error) return error;
  const { id } = await params;
  const result = await getOrStartSession(ctx.tenant.id, ctx.user.id, Number(id));
  if (result === "not_found") return NextResponse.json({ error: "This poll no longer exists.", code: "not_found" }, { status: 404 });
  if (result === "no_questions") return NextResponse.json({ error: "This poll has no questions.", code: "no_questions" }, { status: 409 });
  return NextResponse.json({ sessionId: result }, { headers: { "Cache-Control": "no-store" } });
}
