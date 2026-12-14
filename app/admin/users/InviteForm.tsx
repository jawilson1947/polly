"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { inviteAction } from "../actions";

export function InviteForm() {
  const [state, action] = useActionState(inviteAction, undefined);
  return (
    <form action={action} className="stack card">
      <FormMessage state={state} />
      <div className="row">
        <label className="grow">
          Email
          <input name="email" type="email" required maxLength={254} defaultValue={state?.fields?.email} key={`e${state?.fields?.email}`} />
        </label>
        <label className="grow">
          <span>Name <span className="hint">(optional)</span></span>
          <input name="name" maxLength={200} defaultValue={state?.fields?.name} key={`n${state?.fields?.name}`} />
        </label>
        <label>
          Role
          <select name="role" defaultValue="facilitator">
            <option value="facilitator">Facilitator</option>
            <option value="admin">Admin</option>
          </select>
        </label>
      </div>
      <p className="small muted">Facilitators build and run polls. Admins can also invite and manage users.</p>
      <div>
        <SubmitButton pendingText="Sending…">Send invitation</SubmitButton>
      </div>
    </form>
  );
}
