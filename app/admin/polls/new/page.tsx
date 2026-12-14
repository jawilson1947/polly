import Link from "next/link";
import { requireTenant } from "@/lib/auth/guards";
import { PollEditor } from "../PollEditor";

export const metadata = { title: "New poll · Polly" };

export default async function NewPollPage() {
  await requireTenant();
  return (
    <>
      <p className="small"><Link href="/admin">← Polls</Link></p>
      <h1>New poll</h1>
      <PollEditor pollId={null} initial={null} />
    </>
  );
}
