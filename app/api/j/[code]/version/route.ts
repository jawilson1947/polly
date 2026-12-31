import { NextResponse } from "next/server";
import { getSessionByCode } from "@/lib/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/j/{code}/version: a number that goes up with every change, so phones can tell they missed one. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSessionByCode((await params).code);
  if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Shared for a second, so a room full of phones costs about one database lookup a second.
  return NextResponse.json({ version: session.stateVersion }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=1" } });
}
