import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/guards";
import { listPollSessions, loadPoll } from "@/lib/polls";
import { deleteSessionAction, startSessionAction } from "../../sessions/actions";
import { deleteSessionWarning, isDeletable, mayDeleteSession } from "@/lib/session-delete";
import { PollEditor } from "../PollEditor";
import { ConfirmButton } from "@/components/forms";
import { ReopenButton } from "../../sessions/ReopenButton";
import { ShareSection } from "@/components/share/ShareSection";
import { deletePollAction, duplicatePollAction } from "../../actions";

export const metadata = { title: "Edit poll · Polly" };

export default async function EditPollPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; sessions?: string }>;
}) {
  const ctx = await requireTenant();
  const { id } = await params;
  const { notice, sessions: show } = await searchParams;
  const showAll = show === "all";
  const pollId = Number(id);
  if (!Number.isInteger(pollId)) notFound();
  const poll = await loadPoll(ctx.tenant.id, pollId);
  if (!poll) notFound();
  const { id: _id, ...initial } = poll;
  const { sessions: pastSessions, total: sessionCount } = await listPollSessions(ctx.tenant.id, poll.id, { all: showAll });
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
        <p className="alert alert-error">This poll still has sessions, so it can&apos;t be deleted. Delete its sessions below first, or keep the poll and its results.</p>
      )}
      {notice === "session_deleted" && <p className="alert alert-ok">Session deleted.</p>}
      {notice === "session_is_live" && <p className="alert alert-error">That session is live. Open its console and end it before deleting it.</p>}
      {notice === "session_not_allowed" && <p className="alert alert-error">Only an organization admin or the person who started a session can reopen or delete it.</p>}
      {notice === "session_other_open" && <p className="alert alert-error">This poll already has a session open. End that one first, then reopen the older one.</p>}
      {notice === "session_not_found" && <p className="alert alert-error">That session no longer exists. It may already have been deleted.</p>}
      {notice === "no_questions" && <p className="alert alert-error">Add at least one question and save before starting a session.</p>}
      {poll.questions.length > 0 ? (
        <ShareSection pollId={poll.id} pollName={poll.name} tenantId={ctx.tenant.id} organization={ctx.tenant.name} />
      ) : (
        <section id="share" className="card share-box">
          <h2 className="h2-tight">Share this poll</h2>
          <p className="muted">Add at least one question and save. Then you can get a QR code, a link and a flyer here.</p>
        </section>
      )}
      {pastSessions.length > 0 && (
        <details className="card sessions-box" open={showAll || notice === "has_sessions" || !!notice?.startsWith("session_") || pastSessions.some((s) => s.status !== "ended")}>
          <summary><strong>Sessions</strong> <span className="muted small">({sessionCount})</span></summary>
          <table className="list">
            <thead><tr><th>Code</th><th>Status</th><th>Started</th><th>Joined</th><th></th></tr></thead>
            <tbody>
              {pastSessions.map((s) => (
                <tr key={s.id}>
                  <td><code>{s.joinCode}</code></td>
                  <td>{s.status === "ended" ? <span className="muted">Ended</span> : s.status === "live" ? <span className="badge badge-ok">Live</span> : <span className="badge">Waiting</span>}</td>
                  <td className="muted small">{s.startedAt ? s.startedAt.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—"}</td>
                  <td>{s.joined}</td>
                  <td>
                    <div className="row">
                      <Link href={`/admin/sessions/${s.id}`}>{s.status === "ended" ? "View results" : "Open console"}</Link>
                      {s.status === "ended" && mayDeleteSession(ctx.role, ctx.user.id, s.startedBy) && (
                        <ReopenButton sessionId={s.id} code={s.joinCode} className="btn-link small">
                          Reopen<span className="sr-only"> session {s.joinCode}</span>
                        </ReopenButton>
                      )}
                      {isDeletable(s.status) && mayDeleteSession(ctx.role, ctx.user.id, s.startedBy) && (
                        <form action={deleteSessionAction}>
                          <input type="hidden" name="sessionId" value={s.id} />
                          {showAll && <input type="hidden" name="all" value="1" />}
                          <ConfirmButton
                            className="btn-link small btn-link-danger"
                            message={deleteSessionWarning({ code: s.joinCode, status: s.status, startedAt: s.startedAt, joined: s.joined, collectsNames: s.registrationMode !== "anonymous" })}
                          >
                            Delete<span className="sr-only"> session {s.joinCode}</span>
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pastSessions.some((s) => isDeletable(s.status) && !mayDeleteSession(ctx.role, ctx.user.id, s.startedBy)) && (
            <p className="small muted">You can reopen or delete the sessions you started. An organization admin can do that for the others.</p>
          )}
          {sessionCount > pastSessions.length && (
            <p className="small">
              Showing the latest {pastSessions.length}. <Link href={`/admin/polls/${poll.id}?sessions=all`} scroll={false}>Show all {sessionCount}</Link>
            </p>
          )}
        </details>
      )}
      <PollEditor pollId={poll.id} initial={initial} />
    </>
  );
}
