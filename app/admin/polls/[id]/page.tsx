import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/guards";
import { listPollSessions, loadPoll } from "@/lib/polls";
import { startSessionAction } from "../../sessions/actions";
import { PollEditor } from "../PollEditor";
import { ConfirmButton } from "@/components/forms";
import { deletePollAction, duplicatePollAction } from "../../actions";

export const metadata = { title: "Edit poll · Polly" };

export default async function EditPollPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const ctx = await requireTenant();
  const { id } = await params;
  const { notice } = await searchParams;
  const pollId = Number(id);
  if (!Number.isInteger(pollId)) notFound();
  const poll = await loadPoll(ctx.tenant.id, pollId);
  if (!poll) notFound();
  const { id: _id, ...initial } = poll;
  const pastSessions = await listPollSessions(ctx.tenant.id, poll.id);
  return (
    <>
      <p className="small"><Link href="/admin">← Polls</Link></p>
      <div className="page-head">
        <h1>{poll.name}</h1>
        <div className="row">
          <form action={startSessionAction}>
            <input type="hidden" name="pollId" value={poll.id} />
            <button className="btn" disabled={poll.questions.length === 0}>Start live session</button>
          </form>
          <form action={duplicatePollAction}>
            <input type="hidden" name="pollId" value={poll.id} />
            <button className="btn-secondary">Duplicate</button>
          </form>
          <form action={deletePollAction}>
            <input type="hidden" name="pollId" value={poll.id} />
            <ConfirmButton message={`Delete the poll "${poll.name}"? This can't be undone.`}>Delete</ConfirmButton>
          </form>
        </div>
      </div>
      {notice === "has_sessions" && (
        <p className="alert alert-error">This poll has been run with an audience, so it can&apos;t be deleted. Its results are kept.</p>
      )}
      {notice === "no_questions" && <p className="alert alert-error">Add at least one question and save before starting a session.</p>}
      {pastSessions.length > 0 && (
        <details className="card sessions-box" open={pastSessions.some((s) => s.status !== "ended")}>
          <summary><strong>Sessions</strong> <span className="muted small">({pastSessions.length})</span></summary>
          <table className="list">
            <thead><tr><th>Code</th><th>Status</th><th>Started</th><th></th></tr></thead>
            <tbody>
              {pastSessions.map((s) => (
                <tr key={s.id}>
                  <td><code>{s.joinCode}</code></td>
                  <td>{s.status === "ended" ? "Ended" : s.status === "live" ? <span className="badge badge-ok">Live</span> : <span className="badge">Waiting</span>}</td>
                  <td className="muted small">{s.startedAt ? s.startedAt.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—"}</td>
                  <td><Link href={`/admin/sessions/${s.id}`}>{s.status === "ended" ? "View results" : "Open console"}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      <PollEditor pollId={poll.id} initial={initial} />
    </>
  );
}
