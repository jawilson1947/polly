import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { beginGoogleSignIn, googleConfigured } from "@/lib/auth/google";

export const dynamic = "force-dynamic";

/** Only allow redirects to paths inside the app. */
function safeNext(v: string | null): string | null {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : null;
}

/** "Sign in with Google" button target: sends the browser to Google's account picker. */
export async function GET(request: NextRequest) {
  if (!googleConfigured()) redirect("/login?error=google_unavailable");
  const url = await beginGoogleSignIn(safeNext(request.nextUrl.searchParams.get("next")));
  redirect(url);
}
