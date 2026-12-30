import Link from "next/link";
import { redirect } from "next/navigation";
import { PollyLogo } from "@/components/Logo";
import { findInvite } from "@/lib/invites";
import { WaitForStart } from "./WaitForStart";

export const metadata = { title: "Join a poll · Polly", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A poll's permanent link, from an email, flyer or sign. */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const invite = await findInvite((await params).code);
  if (invite?.joinCode) redirect(`/j/${invite.joinCode}`);
  return (
    <main className="phone-card">
      <p className="brand"><PollyLogo size={22} /></p>
      {invite ? (
        <WaitForStart code={invite.code} pollName={invite.pollName} />
      ) : (
        <>
          <h1>Poll not found</h1>
          <p className="muted">This poll may have been deleted. Check with whoever sent you the link. If you can see a code on the screen, enter it instead.</p>
          <p><Link href="/j" className="btn btn-big">Enter a code</Link></p>
        </>
      )}
    </main>
  );
}
