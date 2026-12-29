"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton, type FormState } from "@/components/forms";
import { money, PLANS, PRICES } from "@/lib/billing-rules";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/** The two plans, each with a button that opens Clover's payment page. */
export function PlanForms({ action, askEmail = false }: { action: Action; askEmail?: boolean }) {
  const [state, formAction] = useActionState(action, undefined);
  const saving = Math.round((1 - PRICES.annual / (PRICES.monthly * 12)) * 100);
  return (
    <form action={formAction} className="stack">
      <FormMessage state={state} />
      {askEmail && (
        <label>
          <span>Email for your receipt <span className="hint">(optional)</span></span>
          <input name="email" type="email" maxLength={254} defaultValue={state?.fields?.email} key={state?.fields?.email} autoComplete="email" />
        </label>
      )}
      <div className="plans">
        {PLANS.map((p) => (
          <section key={p.id} className="card plan">
            <strong>{p.label}</strong>
            <p className="plan-price">{money(PRICES[p.id])} <span>per {p.per}</span></p>
            <p className="small muted">{p.id === "annual" ? `Saves about ${saving}% over paying monthly.` : "Pay one month at a time."}</p>
            <SubmitButton name="interval" value={p.id} pendingText="Opening Clover…">Pay {money(PRICES[p.id])}</SubmitButton>
          </section>
        ))}
      </div>
      <p className="small muted">You&apos;ll pay by card on Clover&apos;s secure page. Polly never sees your card number. This is a one-time payment and doesn&apos;t renew automatically.</p>
    </form>
  );
}
