import { NextResponse } from "next/server";
import { findInvite } from "@/lib/invites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/p/{code}: the join code of the poll's running session, or null while it isn't running. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const invite = await findInvite((await params).code);
  if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // Everyone waiting gets the same answer, so a few seconds of shared caching spares the database.
  return NextResponse.json({ joinCode: invite.joinCode }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=3" } });
}
