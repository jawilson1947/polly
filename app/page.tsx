import Link from "next/link";

export default function Home() {
  return (
    <main className="landing">
      <h1>Polly</h1>
      <p>Live audience polling for PowerPoint.</p>
      <p><Link href="/j" className="btn">Join a poll</Link></p>
      <p><Link href="/login">Facilitator sign in</Link></p>
    </main>
  );
}
