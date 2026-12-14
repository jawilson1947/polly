import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Opened by the add-in in a PowerPoint dialog: sign in normally, then hand a token back. */
export default async function AddinSignIn() {
  const user = await getCurrentUser();
  redirect(user ? "/addin/signin/complete" : "/login?next=/addin/signin/complete");
}
