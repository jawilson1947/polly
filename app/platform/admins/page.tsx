import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/db/schema";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { ConfirmButton } from "@/components/forms";
import { AddAdminForm } from "./AddAdminForm";
import { resendPlatformInviteAction, resetAdminTwoStepAction, revokePlatformAdminAction } from "./actions";

export const metadata = { title: "Platform admins · Polly" };

export default async function PlatformAdminsPage() {
  const me = await requirePlatformAdmin();
  const admins = await getDb()
    .select({ id: users.id, email: users.email, name: users.name, passwordHash: users.passwordHash, totpEnabledAt: users.totpEnabledAt, lastLoginAt: users.lastLoginAt })
    .from(users)
    .where(eq(users.isPlatformAdmin, true))
    .orderBy(asc(users.email));
  return (
    <>
      <h1>Platform admins</h1>
      <table className="list">
        <thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Two-step</th><th>Last sign-in</th><th></th></tr></thead>
        <tbody>
          {admins.map((a) => {
            const isMe = a.id === me.id;
            return (
              <tr key={a.id}>
                <td>{a.name ?? <span className="muted">—</span>}{isMe && <span className="muted small"> (you)</span>}</td>
                <td>{a.email}</td>
                <td>{a.passwordHash ? <span className="badge badge-ok">Active</span> : <span className="badge badge-warn">Invited</span>}</td>
                <td>{a.totpEnabledAt ? <span className="badge badge-ok">On</span> : <span className="badge badge-warn">Not set up</span>}</td>
                <td className="muted small">{a.lastLoginAt ? a.lastLoginAt.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—"}</td>
                <td>
                  {!isMe && (
                    <div className="row">
                      {!a.passwordHash && (
                        <form action={resendPlatformInviteAction}>
                          <input type="hidden" name="userId" value={a.id} />
                          <button className="btn-link small">Resend invitation</button>
                        </form>
                      )}
                      {a.totpEnabledAt && (
                        <form action={resetAdminTwoStepAction}>
                          <input type="hidden" name="userId" value={a.id} />
                          <ConfirmButton className="btn-link small" message={`Reset two-step sign-in for ${a.email}? They'll set it up again at their next sign-in. Use this if they lost their phone.`}>
                            Reset two-step
                          </ConfirmButton>
                        </form>
                      )}
                      {admins.length > 1 && (
                        <form action={revokePlatformAdminAction}>
                          <input type="hidden" name="userId" value={a.id} />
                          <ConfirmButton className="btn-link small btn-link-danger" message={`Remove platform admin access from ${a.email}? They'll be signed out. Their organization memberships stay.`}>
                            Remove
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2>Add a platform admin</h2>
      <AddAdminForm />
    </>
  );
}
