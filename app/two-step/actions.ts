"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { confirmTotpSetup } from "@/lib/auth/mfa";

export type SetupState = { error?: string; codes?: string[] } | undefined;

export async function confirmSetupAction(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session ended. Sign in again." };
  if (user.totpEnabled) return { error: "Two-step sign-in is already on for this account." };
  const codes = await confirmTotpSetup(user.id, String(formData.get("code") ?? ""));
  if (!codes) return { error: "That code isn't right. Make sure your phone's clock is set automatically, then try the newest code." };
  return { codes };
}
