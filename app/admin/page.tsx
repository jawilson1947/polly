import Link from "next/link";
import { requireTenant } from "@/lib/auth/guards";
import { listPolls } from "@/lib/polls";

export const metadata = { title: "Polls · Polly" };

export default async function PollsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const ctx = await requireTenant();
  const { notice } = await searchParams;
  const polls = await listPolls(ctx.tenant.id);
  return (
    <>
      <div className="page-head">
        <h1>Polls</h1>
        <Link href="/admin/polls/new" className="btn">New poll</Link>
      </div>
      {notice === "deleted" && <p className="alert alert-ok">Poll deleted.</p>}
      {polls.length === 0 ? (
        <p className="empty">No polls yet. Create your first poll to get started.</p>
      ) : (
        <table className="list">
          <thead><tr><th>Name</th><th>Questions</th><th>Timer</th><th>Created by</th><th>Last changed</th></tr></thead>
          <tbody>
            {polls.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/admin/polls/${p.id}`}>{p.name}</Link></td>
                <td>{p.questionCount}</td>
                <td>{p.responseTimerSeconds} s</td>
                <td className="muted">{p.createdByName ?? p.createdByEmail ?? "—"}</td>
                <td className="muted small">{p.updatedAt.toISOString().slice(0, 16).replace("T", " ")} UTC</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
