import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { tenantMembers, users } from "@/db/schema";
import { requireTenant } from "@/lib/auth/guards";
import { changeRoleAction, removeMemberAction, resendInviteAction } from "../actions";
import { InviteForm } from "./InviteForm";
import { ConfirmButton } from "@/components/forms";

export const metadata = { title: "Users · Polly" };

export default async function UsersPage() {
  const ctx = await requireTenant(["admin"]);
  const members = await getDb()
    .select({ userId: users.id, email: users.email, name: users.name, role: tenantMembers.role, passwordHash: users.passwordHash, lastLoginAt: users.lastLoginAt })
    .from(tenantMembers)
    .innerJoin(users, eq(users.id, tenantMembers.userId))
    .where(eq(tenantMembers.tenantId, ctx.tenant.id))
    .orderBy(asc(users.email));
  const admins = members.filter((m) => m.role === "admin").length;

  return (
    <>
      <h1>Users</h1>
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
                </td>
                <td>
                  <div className="row">
                    {!m.passwordHash && (
                      <form action={resendInviteAction}>
                        <input type="hidden" name="userId" value={m.userId} />
                        <button className="btn-link small">Resend invitation</button>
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
      <h2>Invite someone</h2>
      <InviteForm />
    </>
  );
}
