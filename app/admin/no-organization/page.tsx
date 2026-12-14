import Link from "next/link";
import { requireUser } from "@/lib/auth/guards";

export default async function NoOrganizationPage() {
  const user = await requireUser();
  return (
    <>
      <h1>No organization yet</h1>
      {user.isPlatformAdmin ? (
        <p className="muted">
          You&apos;re not a member of any organization. Create one or add yourself from the{" "}
          <Link href="/platform">platform area</Link>.
        </p>
      ) : (
        <p className="muted">Your account isn&apos;t part of an organization. Ask your organization&apos;s admin to invite you again.</p>
      )}
    </>
  );
}
