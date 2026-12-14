import Link from "next/link";
import { readPendingMfa } from "@/lib/auth/mfa";
import { VerifyForm } from "../../forms";

export const metadata = { title: "Two-step sign-in · Polly" };
export const dynamic = "force-dynamic";

export default async function VerifyPage() {
  const pending = await readPendingMfa();
  if (!pending) {
    return (
      <>
        <h1>Sign-in timed out</h1>
        <p className="muted">Start again with your email and password.</p>
        <p><Link href="/login">Go to sign in</Link></p>
      </>
    );
  }
  return (
    <>
      <h1>Two-step sign-in</h1>
      <p className="muted">Enter the 6-digit code from your authenticator app. Lost your phone? Enter one of your recovery codes instead.</p>
      <VerifyForm />
    </>
  );
}
