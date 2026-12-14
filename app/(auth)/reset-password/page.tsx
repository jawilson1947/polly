import Link from "next/link";
import { peekToken } from "@/lib/auth/tokens";
import { ResetForm } from "../forms";

export const metadata = { title: "Choose a new password · Polly" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = (await peekToken(token, "password_reset")) !== null;
  if (!valid) {
    return (
      <>
        <h1>Link expired</h1>
        <p className="muted">This reset link has expired or was already used.</p>
        <p><Link href="/forgot-password">Send a new link</Link></p>
      </>
    );
  }
  return (
    <>
      <h1>Choose a new password</h1>
      <ResetForm token={token} />
    </>
  );
}
