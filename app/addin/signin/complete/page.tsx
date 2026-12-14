import { requireUser } from "@/lib/auth/guards";
import { CompleteSignIn } from "./CompleteSignIn";
import { PollyLogo } from "@/components/Logo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Signed in · Polly" };

export default async function AddinSignInComplete() {
  const user = await requireUser();
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="brand"><PollyLogo size={22} /></p>
        <CompleteSignIn name={user.name ?? user.email} />
      </div>
    </div>
  );
}
