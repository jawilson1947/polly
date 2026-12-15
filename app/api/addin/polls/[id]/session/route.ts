import { NextResponse } from "next/server";
import { apiTenant } from "@/lib/api-auth";
import { getOrStartSession, setSessionTheme } from "@/lib/sessions";
import { parseTheme } from "@/lib/themes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/addin/polls/{id}/session: the poll's running session, started if needed (slideshow start).
 * Optional JSON body { theme, primary }: the slide's colors and title font, saved on the session
 * so the presenter view can match the deck.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await apiTenant();
  if (error) return error;
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { theme?: unknown; primary?: unknown } | null;
  const result = await getOrStartSession(ctx.tenant.id, ctx.user.id, Number(id));
  if (result === "not_found") return NextResponse.json({ error: "This poll no longer exists.", code: "not_found" }, { status: 404 });
  if (result === "no_questions") return NextResponse.json({ error: "This poll has no questions.", code: "no_questions" }, { status: 409 });
  const theme = parseTheme(body?.theme);
  if (theme) await setSessionTheme(ctx.tenant.id, result, theme, body?.primary === true);
  return NextResponse.json({ sessionId: result }, { headers: { "Cache-Control": "no-store" } });
}
