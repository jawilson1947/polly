import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { polls } from "@/db/schema";
import { requireTenant } from "@/lib/auth/guards";
import { buildPublicState, computeResults, getSession, listSessionQuestions } from "@/lib/sessions";
import { joinedCount } from "@/lib/participants";
import { mayDeleteSession } from "@/lib/session-delete";
import { appBaseUrl } from "@/lib/urls";
import { ShareSection } from "@/components/share/ShareSection";
import { HostConsole } from "./HostConsole";

export const metadata = { title: "Live session · Polly" };
export const dynamic = "force-dynamic";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant();
  const { id } = await params;
  const session = await getSession(ctx.tenant.id, Number(id));
  if (!session) notFound();
  const [poll] = await getDb().select({ id: polls.id, name: polls.name }).from(polls).where(eq(polls.id, session.pollId)).limit(1);
  const questions = await listSessionQuestions(session.id);
  const joinUrl = `${await appBaseUrl()}/j/${session.joinCode}`;
  const qrSvg = await QRCode.toString(joinUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  const state = await buildPublicState(session);
  const results = session.currentSessionQuestionId ? await computeResults(session.currentSessionQuestionId) : null;

  return (
    <>
      <p className="small"><Link href={`/admin/polls/${poll?.id}`}>← {poll?.name ?? "Poll"}</Link></p>
      <HostConsole
        // Start fresh after a reopen.
        key={session.reopenedAt?.getTime() ?? 0}
        sessionId={session.id}
        joinUrl={joinUrl}
        qrSvg={qrSvg}
        questions={questions.map((q) => ({
          id: q.id,
          number: q.position,
          prompt: q.prompt,
          answerType: q.answerType,
          timerSeconds: q.timerEnabled ? q.timerSeconds : null,
        }))}
        initial={{ ok: true, state, results, joined: await joinedCount(session.id) }}
        canManage={mayDeleteSession(ctx.role, ctx.user.id, session.startedBy)}
        startedAt={session.startedAt?.getTime() ?? null}
      />
      {poll && session.status !== "ended" && <ShareSection folded pollId={poll.id} pollName={poll.name} tenantId={ctx.tenant.id} organization={ctx.tenant.name} />}
    </>
  );
}
