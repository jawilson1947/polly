"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireBillingAdmin } from "@/lib/auth/guards";
import { getBilling, replacePayLink, startCheckout } from "@/lib/billing";
import { isInterval } from "@/lib/billing-rules";
import type { FormState } from "@/components/forms";

export async function payAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireBillingAdmin();
  const interval = formData.get("interval");
  const tenant = await getBilling(ctx.tenant.id);
  if (!tenant || !isInterval(interval)) return { error: "Choose a plan." };
  const r = await startCheckout({ tenant, interval, returnPath: "/admin/billing", userId: ctx.user.id, email: ctx.user.email });
  if (!r.ok) return { error: r.error };
  redirect(r.href);
}

export async function replacePayLinkAction(): Promise<void> {
  const ctx = await requireBillingAdmin();
  await replacePayLink(ctx.tenant.id);
  revalidatePath("/admin/billing");
}
