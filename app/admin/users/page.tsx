import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { tenantMembers, users } from "@/db/schema";
import { requireTenant } from "@/lib/auth/guards";
import { resettableByOrg } from "@/lib/auth/two-step-reset";
import { changeRoleAction, removeMemberAction, resendInviteAction, resetTwoStepAction } from "../actions";
import { InviteForm } from "./InviteForm";
import { ConfirmButton } from "@/components/forms";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { title: "Users · Polly" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const ctx = await requireTenant(["admin"]);
  const { notice } = await searchParams;
  const members = await getDb()
    .select({ userId: users.id, email: users.email, name: users.name, role: tenantMembers.role, passwordHash: users.passwordHash, lastLoginAt: users.lastLoginAt, twoStepAt: users.totpEnabledAt })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .where(eq(tenantMembers.tenantId, ctx.tenant.id))
    .orderBy(asc(users.email));
  const admins = members.filter((m) => m.role === "admin").length;

  const resettable = await resettableByOrg(ctx.tenant.id);
  const needsSupport = members.some((m) => m.twoStepAt && m.userId !== ctx.user.id && !resettable.has(m.userId));

  return (
    <>
      <h1>Users</h1>
      {notice === "two_step_reset" && <p className="alert alert-ok">Two-step sign-in was reset. They&apos;ve been signed out and emailed.</p>}
      {notice === "two_step_not_reset" && <p className="alert alert-error">Two-step sign-in wasn&apos;t reset. It may already be off, or only Polly support can reset it for this person.</p>}
      <table className="list">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {members.map((m) => {
            const isMe = m.userId === ctx.user.id;
            const lastAdmin = m.role === "admin" && admins <= 1;
            return (
              <tr key={m.userId}>
                <td>{m.name ?? <span className="muted">—</span>}{isMe && <span className="muted small"> (you)</span>}</td>
                <td>{m.email}</td>
                <td>
                  {isMe || lastAdmin ? (
                    m.role === "admin" ? "Admin" : "Facilitator"
                  ) : (
                    <form action={changeRoleAction} className="row">
                      <input type="hidden" name="userId" value={m.userId} />
                      <select name="role" defaultValue={m.role} aria-label={`Role for ${m.email}`}>
                        <option value="facilitator">Facilitator</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button className="btn-link small">Save</button>
                    </form>
                  )}
                </td>
                <td>
                  {m.passwordHash ? (
                    <span className="badge badge-ok">Active</span>
                  ) : (
                    <span className="badge badge-warn">Invited</span>
                  )}
                  {m.twoStepAt && <div className="small muted">Two-step on</div>}
                </td>
                <td>
                  <div className="row">
                    {!m.passwordHash && (
                      <form action={resendInviteAction}>
                        <input type="hidden" name="userId" value={m.userId} />
                        <button className="btn-link small">Resend invitation</button>
                      </form>
                    )}
                    {m.twoStepAt && !isMe && resettable.has(m.userId) && (
                      <form action={resetTwoStepAction}>
                        <input type="hidden" name="userId" value={m.userId} />
                        <ConfirmButton
                          className="btn-link small"
                          message={`Turn off two-step sign-in for ${m.email}? Do this only if they lost their phone and recovery codes, and you're sure it's them asking. They'll be signed out and emailed.`}
                        >
                          Reset two-step
                        </ConfirmButton>
                      </form>
                    )}
                    {!isMe && !lastAdmin && (
                      <form action={removeMemberAction}>
                        <input type="hidden" name="userId" value={m.userId} />
                        <ConfirmButton className="btn-link small btn-link-danger" message={`Remove ${m.email} from ${ctx.tenant.name}?`}>Remove</ConfirmButton>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {needsSupport && (
        <p className="small muted">Some people here also use Polly in another organization or run Polly itself. If they lose their phone, write to {SUPPORT_EMAIL}.</p>
      )}
      <h2>Invite someone</h2>
      <InviteForm />
    </>
  );
}
