"use server";

import { requireUser } from "@/lib/auth/guards";
import { createSession } from "@/lib/auth/session";

/** Issues a separate sign-in token for the PowerPoint add-in (sent as a Bearer token). */
export async function createAddinTokenAction(): Promise<string> {
  const user = await requireUser();
  return createSession(user.id, { cookie: false });
}
