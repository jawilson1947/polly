import Link from "next/link";
import { asc, count, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { tenantMembers, tenants } from "@/db/schema";
import { StatusBadge } from "@/components/StatusBadge";
import { CreateTenantForm } from "./forms";

export const metadata = { title: "Organizations · Polly" };

export default async function PlatformHome() {
  const db = getDb();
  const rows = await db
    .select({ id: tenants.id, name: tenants.name, slug: tenants.slug, status: tenants.status, createdAt: tenants.createdAt, members: count(tenantMembers.userId) })
    .from(tenants)
    .leftJoin(tenantMembers, eq(tenantMembers.tenantId, tenants.id))
    .groupBy(tenants.id)
    .orderBy(asc(tenants.name));
  return (
    <>
      <h1>Organizations</h1>
      {rows.length === 0 ? (
        <p className="empty">No organizations yet. Create the first one below.</p>
      ) : (
        <table className="list">
          <thead>
            <tr><th>Name</th><th>Short name</th><th>Members</th><th>Status</th><th>Created</th></tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td><Link href={`/platform/tenants/${t.id}`}>{t.name}</Link></td>
                <td className="muted">{t.slug}</td>
                <td>{t.members}</td>
                <td><StatusBadge status={t.status} /></td>
                <td className="muted small">{t.createdAt.toISOString().slice(0, 10)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>New organization</h2>
      <CreateTenantForm />
    </>
  );
}
