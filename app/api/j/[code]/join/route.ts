import { NextResponse, type NextRequest } from "next/server";
import { buildPublicState, getSessionByCode } from "@/lib/sessions";
import { ensureDeviceId, myAnswer, needsRegistration, registrationProblem, upsertParticipant } from "@/lib/participants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/j/{code}/join  { deviceId?, name?, email? }
 * Registers this device for the session (anonymous by default) and returns the current state.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const session = await getSessionByCode(code);
  if (!session) return NextResponse.json({ error: "We couldn't find that code. Check it and try again." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { deviceId?: unknown; name?: unknown; email?: unknown };
  const deviceId = await ensureDeviceId(body.deviceId);
  const state = await buildPublicState(session);
  if (session.status === "ended") return NextResponse.json({ deviceId, state, needsRegistration: false, answer: null });

  const registration =
    typeof body.name === "string" || typeof body.email === "string"
      ? { name: typeof body.name === "string" ? body.name : undefined, email: typeof body.email === "string" ? body.email : undefined }
      : undefined;
  if (registration) {
    const problem = registrationProblem(session.registrationMode, registration);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  const participant = await upsertParticipant({
    sessionId: session.id,
    deviceId,
    mode: session.registrationMode,
    registration,
    userAgent: req.headers.get("user-agent"),
  });
  const answer = state.question ? await myAnswer(participant.id, state.question.id) : null;
  return NextResponse.json(
    { deviceId, state, needsRegistration: needsRegistration(session.registrationMode, participant), answer },
    { headers: { "Cache-Control": "no-store" } },
  );
}
