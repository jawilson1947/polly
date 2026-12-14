import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/auth/guards";
import { getSession } from "@/lib/sessions";
import { Presenter } from "./Presenter";

export const metadata = { title: "Presenter · Polly" };
export const dynamic = "force-dynamic";

export default async function PresentPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireTenant();
  const { id } = await params;
  const session = await getSession(ctx.tenant.id, Number(id));
  if (!session) notFound();
  return <Presenter sessionId={session.id} />;
}
