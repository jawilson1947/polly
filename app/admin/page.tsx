import Link from "next/link";
import { headers } from "next/headers";
import { requireTenant } from "@/lib/auth/guards";
import { listPolls } from "@/lib/polls";
import { showTwoStepTip } from "@/lib/two-step-tip";
import { hideTwoStepTipAction } from "./actions";
import { manifestPath, platformFromUserAgent, windowsSetupPath } from "@/lib/addin-setup";

export const metadata = { title: "Polls · Polly" };

export default async function PollsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const ctx = await requireTenant();
  const { notice } = await searchParams;
  const polls = await listPolls(ctx.tenant.id);
  const platform = platformFromUserAgent((await headers()).get("user-agent"));
  return (
    <>
      {(await showTwoStepTip(ctx)) && (
        <section className="card tip" aria-label="Security tip">
          <p>
            <strong>Protect your admin account.</strong> You control who can use Polly at {ctx.tenant.name}. With two-step sign-in,
            a stolen password isn&apos;t enough to get in.
          </p>
          <div className="row">
            <Link href="/two-step/setup" className="btn-secondary">Set up two-step sign-in</Link>
            <form action={hideTwoStepTipAction}>
              <button className="btn-link small">Hide this tip</button>
            </form>
          </div>
        </section>
      )}
      <div className="page-head">
        <h1>Polls</h1>
        <Link href="/admin/polls/new" className="btn">New poll</Link>
      </div>
      {notice === "deleted" && <p className="alert alert-ok">Poll deleted.</p>}
      {notice === "session_gone" && <p className="alert alert-error">That session no longer exists. It may already have been deleted.</p>}
      {polls.length === 0 ? (
        <p className="empty">No polls yet. Create your first poll to get started.</p>
      ) : (
        <table className="list polls-list">
          <thead><tr><th>Name</th><th>Share</th><th>Questions</th><th>Timer</th><th>Created by</th><th>Last changed</th></tr></thead>
          <tbody>
            {polls.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/admin/polls/${p.id}`}>{p.name}</Link></td>
                <td><Link href={`/admin/polls/${p.id}#share`} className="btn-secondary btn-small">Share<span className="sr-only"> {p.name}</span></Link></td>
                <td>{p.questionCount}</td>
                <td>{p.responseTimerSeconds} s</td>
                <td className="muted">{p.createdByName ?? p.createdByEmail ?? "—"}</td>
                <td className="muted small">{p.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <section className="card addin-section addin-callout">
        <h2 className="h2-tight">Don&apos;t see Polly in PowerPoint?</h2>
        <p>Install the add-in yourself, with or without a Microsoft 365 work account. You can also run your polls without it.</p>
        <p className="row">
          <a className="btn" href={platform === "windows" ? windowsSetupPath : manifestPath} download>
            Download add-in{platform === "windows" ? " for Windows" : platform === "mac" ? " for Mac" : ""}
          </a>
          <Link className="btn-secondary" href={`/admin/addin?how=${platform}`}>Installation help</Link>
        </p>
      </section>
    </>
  );
}
