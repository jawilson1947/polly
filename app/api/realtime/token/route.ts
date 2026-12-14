import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ablyRest } from "@/lib/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/realtime/token — issues a short-lived Ably token request.
 *
 * Phase 0: subscribe + presence on any session channel, so the wiring can be tested.
 * Phase 2 narrows this to the caller's own session, uses the participant ID as the
 * clientId, and gives publish rights only to the facilitator.
 */
export async function GET() {
  const ably = ablyRest();
  if (!ably) {
    return NextResponse.json({ error: "Real-time is not configured (ABLY_API_KEY missing)." }, { status: 503 });
  }
  try {
    const tokenRequest = await ably.auth.createTokenRequest({
      clientId: `anon-${randomUUID()}`,
      capability: { "session:*": ["subscribe", "presence"] },
      ttl: 60 * 60 * 1000,
    });
    return NextResponse.json(tokenRequest, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("realtime token failed", err);
    return NextResponse.json({ error: "Could not issue a real-time token." }, { status: 500 });
  }
}
