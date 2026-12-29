"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { startCheckout, tenantFromPayToken } from "@/lib/billing";
import { isInterval } from "@/lib/billing-rules";
import type { FormState } from "@/components/forms";

export async function payByLinkAction(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const tenant = await tenantFromPayToken(String(token));
  if (!tenant) return { error: "This payment link no longer works. Ask for a new one." };
  const interval = formData.get("interval");
  if (!isInterval(interval)) return { error: "Choose a plan." };
  const typed = String(formData.get("email") ?? "").trim();
  const email = typed ? z.email().max(254).safeParse(typed) : null;
  if (email && !email.success) return { error: "Enter a valid email address, or leave it blank.", fields: { email: typed } };
  const r = await startCheckout({ tenant, interval, returnPath: `/pay/${token}`, userId: null, email: email?.data ?? null });
  if (!r.ok) return { error: r.error, fields: { email: typed } };
  redirect(r.href);
}
