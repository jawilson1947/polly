import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/db/schema";
import { normalizeEmail } from "@/lib/auth/crypto";
import { completeGoogleSignIn } from "@/lib/auth/google";
import { setPendingMfa } from "@/lib/auth/mfa";
import { createSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Google sends the browser back here. Polly is invite-only, so the Google email must
 * match an existing Polly account (an accepted or still-pending invitation). Accounts
 * with two-step sign-in still have to enter their code afterwards.
 */
export async function GET(request: NextRequest) {
  const result = await completeGoogleSignIn(request.nextUrl.searchParams);
  if (!result.ok) redirect(`/login?error=google_${result.reason}`);

  const { identity } = result;
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.email, normalizeEmail(identity.email))).limit(1);
  if (!user) redirect("/login?error=google_no_account");

  const next = identity.next;
  if (user.totpEnabledAt) {
    await setPendingMfa(user.id, next);
    redirect("/login/verify");
  }
  await db
    .update(users)
    .set({
      lastLoginAt: new Date(),
      // An invited person who signs in with Google before setting a password gets their Google name.
      ...(!user.name && identity.name ? { name: identity.name.slice(0, 200) } : {}),
    })
    .where(eq(users.id, user.id));
  await createSession(user.id);
  redirect(next ?? (user.isPlatformAdmin ? "/platform" : "/admin"));
}
