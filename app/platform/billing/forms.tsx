"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { PRICES, type BillingInterval } from "@/lib/billing-rules";
import { giveDaysAction, recordPaymentAction } from "./actions";

export function GiveDaysForm({ tenantId }: { tenantId: number }) {
  const [state, action] = useActionState(giveDaysAction, undefined);
  return (
    <form action={action} className="card stack">
      <h3>Give free days</h3>
      <p className="small muted">Added to the due date, or to today if it has passed. Restores access if billing suspended it.</p>
      <FormMessage state={state} />
      <input type="hidden" name="tenantId" value={tenantId} />
      <div className="row">
        <label>Days<input name="days" type="number" min={1} max={366} defaultValue={30} required /></label>
        <SubmitButton className="btn-secondary">Add days</SubmitButton>
      </div>
    </form>
  );
}

export function RecordPaymentForm({ tenantId }: { tenantId: number }) {
  const [state, action] = useActionState(recordPaymentAction, undefined);
  const [interval, setInterval] = useState<BillingInterval>("annual");
  return (
    <form action={action} className="card stack">
      <h3>Record a payment</h3>
      <p className="small muted">For checks and other payments made outside Clover. Emails a receipt to the admins.</p>
      <FormMessage state={state} />
      <input type="hidden" name="tenantId" value={tenantId} />
      <div className="row">
        <label>
          Plan
          <select name="interval" value={interval} onChange={(e) => setInterval(e.target.value as BillingInterval)}>
            <option value="annual">Annual</option>
            <option value="monthly">Monthly</option>
          </select>
        </label>
        <label>
          Paid by
          <select name="method" defaultValue="check">
            <option value="check">Check</option>
            <option value="cash">Cash</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>Amount ($)<input key={interval} name="amount" type="number" step="0.01" min="0.01" defaultValue={(PRICES[interval] / 100).toFixed(2)} required /></label>
      </div>
      <label><span>Note <span className="hint">(check number, only you see this)</span></span><input name="note" maxLength={300} /></label>
      <div><SubmitButton className="btn-secondary">Record payment</SubmitButton></div>
    </form>
  );
}
