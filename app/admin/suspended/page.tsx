import { getTenantContext, requireUser } from "@/lib/auth/guards";

export default async function SuspendedPage() {
  await requireUser();
  const ctx = await getTenantContext();
  return (
    <>
      <h1>Account suspended</h1>
      <p className="muted">
        {ctx?.tenant.name ?? "This organization"} is currently suspended. Contact Polly support at ouc-it@oucsda.org to restore access.
      </p>
    </>
  );
}
