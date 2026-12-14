import Link from "next/link";
import { getSessionByCode, normalizeCode } from "@/lib/sessions";
import { PhoneApp } from "./PhoneApp";
import { PollyLogo } from "@/components/Logo";

export const metadata = { title: "Polly" };
export const dynamic = "force-dynamic";

export default async function SessionJoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const session = await getSessionByCode(code);
  if (!session) {
    return (
      <main className="phone-card">
        <p className="brand"><PollyLogo size={22} /></p>
        <h1>Code not found</h1>
        <p className="muted">We couldn&apos;t find a poll with the code {normalizeCode(code)}. Check the code on the screen and try again.</p>
        <p><Link href="/j" className="btn btn-big">Enter a code</Link></p>
      </main>
    );
  }
  return <PhoneApp code={session.joinCode} />;
}
