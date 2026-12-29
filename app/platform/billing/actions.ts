"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { payments, paymentMethods } from "@/db/schema";
import { getDb } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { getBilling, giveDays, markRefunded, recordPayment, setComplimentary, settlePayment } from "@/lib/billing";
import { startTestPayment } from "@/lib/clover-test";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/forms";

const done = (tenantId: number) => {
  revalidatePath(`/platform/tenants/${tenantId}`);
  revalidatePath("/platform/billing");
};

export async function testPaymentAction(_prev: FormState): Promise<FormState> {
  const me = await requirePlatformAdmin();
  const r = await startTestPayment(me.id);
  if (!r.ok) return { error: r.error };
  redirect(r.href);
}

export async function setFreeAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const tenantId = Number(formData.get("tenantId"));
  await setComplimentary(tenantId, formData.get("free") === "1");
  done(tenantId);
}

export async function giveDaysAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requirePlatformAdmin();
  const tenantId = Number(formData.get("tenantId"));
  const days = z.coerce.number().int().min(1).max(366).safeParse(formData.get("days"));
  if (!days.success) return { error: "Enter 1 to 366 days." };
  await giveDays(tenantId, days.data);
  done(tenantId);
  return { message: `Added ${days.data} free day${days.data === 1 ? "" : "s"}.` };
}

const manual = z.object({
  tenantId: z.coerce.number().int().positive(),
  interval: z.enum(["monthly", "annual"]),
  method: z.enum(paymentMethods).exclude(["clover"]),
  amount: z.coerce.number().min(0.01, "Enter the amount received.").max(100000),
  note: z.string().trim().max(300),
});

export async function recordPaymentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requirePlatformAdmin();
  const p = manual.safeParse(Object.fromEntries(formData));
  if (!p.success) return { error: p.error.issues[0].message };
  if (!(await getBilling(p.data.tenantId))) return { error: "Organization not found." };
  await recordPayment({ ...p.data, amountCents: Math.round(p.data.amount * 100), note: p.data.note || null, userId: me.id });
  done(p.data.tenantId);
  return { message: "Payment recorded and receipt sent." };
}

/** The payment must belong to the organization shown on the page. */
async function ownPayment(formData: FormData): Promise<{ id: number; tenantId: number } | null> {
  const [p] = await getDb()
    .select({ id: payments.id, tenantId: payments.tenantId })
    .from(payments)
    .where(and(eq(payments.id, Number(formData.get("paymentId"))), eq(payments.tenantId, Number(formData.get("tenantId")))))
    .limit(1);
  return p ?? null;
}

export async function markPaidAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const p = await ownPayment(formData);
  if (!p) return;
  await settlePayment(p.id);
  done(p.tenantId);
}

export async function markRefundedAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const p = await ownPayment(formData);
  if (!p) return;
  await markRefunded(p.id);
  done(p.tenantId);
}
