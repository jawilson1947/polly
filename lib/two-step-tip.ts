import "server-only";
import { cookies } from "next/headers";
import type { TenantContext } from "@/lib/auth/guards";

const COOKIE = "polly_two_step_tip";
const DAYS = 90;

/** Suggests two-step sign-in to organization admins who haven't turned it on or hidden the tip in this browser. */
export async function showTwoStepTip(ctx: TenantContext): Promise<boolean> {
  if (ctx.role !== "admin" || ctx.user.totpEnabled) return false;
  return (await cookies()).get(COOKIE)?.value !== String(ctx.user.id);
}

export async function hideTwoStepTip(userId: number): Promise<void> {
  (await cookies()).set(COOKIE, String(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: 60 * 60 * 24 * DAYS,
  });
}
