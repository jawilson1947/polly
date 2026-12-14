import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/db/schema";
import { peekToken } from "@/lib/auth/tokens";
import { AcceptInviteForm } from "../forms";

export const metadata = { title: "Accept invitation · Polly" };
export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const userId = await peekToken(token, "invite");
  const [user] = userId
    ? await getDb().select({ email: users.email, name: users.name }).from(users).where(eq(users.id, userId)).limit(1)
    : [];
  if (!user) {
    return (
      <>
        <h1>Invitation expired</h1>
        <p className="muted">This invitation has expired or was already used. Ask your organization&apos;s admin to send a new one.</p>
        <p><Link href="/login">Go to sign in</Link></p>
      </>
    );
  }
  return (
    <>
      <h1>Welcome to Polly</h1>
      <p className="muted">Set up your account to get started.</p>
      <AcceptInviteForm token={token} email={user.email} name={user.name ?? ""} />
    </>
  );
}
