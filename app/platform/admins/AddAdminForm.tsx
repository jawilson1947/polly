"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { addPlatformAdminAction } from "./actions";

export function AddAdminForm() {
  const [state, action] = useActionState(addPlatformAdminAction, undefined);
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
      </div>
      <p className="small muted">Platform admins can create, suspend and manage every organization. They must use two-step sign-in.</p>
      <div>
        <SubmitButton pendingText="Adding…">Add platform admin</SubmitButton>
      </div>
    </form>
  );
}
