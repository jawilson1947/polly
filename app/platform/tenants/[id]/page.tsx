import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { tenantMembers, tenants, users } from "@/db/schema";
import { StatusBadge } from "@/components/StatusBadge";
import { PlatformInviteForm } from "../../forms";
import { getBilling } from "@/lib/billing";
import { BillingPanel } from "../../billing/BillingPanel";
import { platformResendInviteAction, platformResetTwoStepAction, setTenantStatusAction } from "../../actions";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { ConfirmButton } from "@/components/forms";

export const metadata = { title: "Organization · Polly" };

export default async function TenantPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  const me = await requirePlatformAdmin();
  const tenantId = Number(id);
  if (!Number.isInteger(tenantId)) notFound();
  const db = getDb();
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  if (!tenant) notFound();
  const billing = await getBilling(tenant.id);
  const members = await db
    .select({ userId: users.id, email: users.email, name: users.name, role: tenantMembers.role, hasPassword: users.passwordHash, lastLoginAt: users.lastLoginAt, twoStepAt: users.totpEnabledAt })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .where(eq(tenantMembers.tenantId, tenantId))
    .orderBy(asc(users.email));

  return (
    <>
      <p className="small"><Link href="/platform">← Organizations</Link></p>
      <div className="page-head">
        <h1>{tenant.name} <StatusBadge status={tenant.status} /></h1>
        <form action={setTenantStatusAction} className="row">
          <input type="hidden" name="tenantId" value={tenant.id} />
          {billing?.billingSuspendedAt ? null : tenant.status === "active" || tenant.status === "past_due" ? (
            <button className="btn-danger" name="status" value="suspended">Suspend</button>
          ) : (
            <button className="btn-secondary" name="status" value="active">Reactivate</button>
          )}
        </form>
      </div>
      {created && <p className="alert alert-ok">Organization created and the invitation was sent.</p>}
      <p className="muted small">Short name: {tenant.slug} · Created {tenant.createdAt.toISOString().slice(0, 10)}</p>
      {billing && <BillingPanel billing={billing} />}

      <h2>Members</h2>
      {members.length === 0 ? (
        <p className="empty">No members yet.</p>
      ) : (
        <table className="list">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.userId}>
                <td>{m.name ?? <span className="muted">—</span>}</td>
                <td>{m.email}</td>
                <td>{m.role === "admin" ? "Admin" : "Facilitator"}</td>
                <td>{m.hasPassword ? <span className="badge badge-ok">Active</span> : <span className="badge badge-warn">Invited</span>}{m.twoStepAt && <div className="small muted">Two-step on</div>}</td>
                <td>
                  {!m.hasPassword && (
                    <form action={platformResendInviteAction}>
                      <input type="hidden" name="tenantId" value={tenant.id} />
                      <input type="hidden" name="userId" value={m.userId} />
                      <button className="btn-link small">Resend invitation</button>
                    </form>
                  )}
                  {m.twoStepAt && m.userId !== me.id && (
                    <form action={platformResetTwoStepAction}>
                      <input type="hidden" name="tenantId" value={tenant.id} />
                      <input type="hidden" name="userId" value={m.userId} />
                      <ConfirmButton
                        className="btn-link small"
                        message={`Turn off two-step sign-in for ${m.email}? Do this only if they lost their phone and recovery codes, and you're sure it's them asking. They'll be signed out and emailed.`}
                      >
                        Reset two-step
                      </ConfirmButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>Invite someone</h2>
      <PlatformInviteForm tenantId={tenant.id} />
    </>
  );
}
