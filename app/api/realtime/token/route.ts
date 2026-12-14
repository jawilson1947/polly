import { NextResponse, type NextRequest } from "next/server";
import { ablyRest } from "@/lib/realtime";
import { getTenantContext } from "@/lib/auth/guards";
import { getSession, getSessionByCode } from "@/lib/sessions";
import { currentParticipant } from "@/lib/participants";
import { channels } from "@/lib/live-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TTL = 60 * 60 * 1000; // 1 hour; the Ably client renews automatically

/**
 * GET /api/realtime/token?code=ABC123          → a phone in that session (listen + presence)
 * GET /api/realtime/token?host=1&session=42    → the facilitator console (listen to state and results)
 */
export async function GET(req: NextRequest) {
  const ably = ablyRest();
  if (!ably) return NextResponse.json({ error: "Real-time is not configured." }, { status: 503 });
  const q = req.nextUrl.searchParams;

  try {
    if (q.get("host")) {
      const ctx = await getTenantContext();
      if (!ctx) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
      const session = await getSession(ctx.tenant.id, Number(q.get("session")));
      if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
      const token = await ably.auth.createTokenRequest({
        clientId: `host-${ctx.user.id}`,
        capability: { [channels.state(session.id)]: ["subscribe"], [channels.results(session.id)]: ["subscribe"] },
        ttl: TTL,
      });
      return NextResponse.json(token, { headers: { "Cache-Control": "no-store" } });
    }

    const session = await getSessionByCode(q.get("code") ?? "");
    if (!session) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const participant = await currentParticipant(session.id);
    if (!participant) return NextResponse.json({ error: "Join the session first." }, { status: 401 });
    const token = await ably.auth.createTokenRequest({
      clientId: `p-${participant.id}`,
      capability: { [channels.state(session.id)]: ["subscribe", "presence"] },
      ttl: TTL,
    });
    return NextResponse.json(token, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("realtime token failed", err);
    return NextResponse.json({ error: "Could not issue a real-time token." }, { status: 500 });
  }
}
