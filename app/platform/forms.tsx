"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { createTenantAction, platformInviteAction } from "./actions";
import { slugify as toSlug } from "@/lib/slug";


export function CreateTenantForm() {
  const [state, action] = useActionState(createTenantAction, undefined);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  return (
    <form action={action} className="stack card">
      <FormMessage state={state} />
      <div className="row">
        <label className="grow">
          Organization name
          <input
            name="name"
            required
            maxLength={200}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugEdited) setSlug(toSlug(e.target.value));
            }}
          />
        </label>
        <label className="grow">
          <span>Short name <span className="hint">(lowercase, used in links)</span></span>
          <input
            name="slug"
            maxLength={100}
            pattern="[a-z0-9](?:[a-z0-9\-]*[a-z0-9])?"
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugEdited(true);
            }}
          />
        </label>
      </div>
      <div className="row">
        <label className="grow">
          First admin&apos;s email
          <input name="adminEmail" type="email" required maxLength={254} defaultValue={state?.fields?.adminEmail} key={`e${state?.fields?.adminEmail}`} />
        </label>
        <label className="grow">
          <span>First admin&apos;s name <span className="hint">(optional)</span></span>
          <input name="adminName" maxLength={200} defaultValue={state?.fields?.adminName} key={`n${state?.fields?.adminName}`} />
        </label>
      </div>
      <div>
        <SubmitButton pendingText="Creating…">Create organization and send invitation</SubmitButton>
      </div>
    </form>
  );
}

export function PlatformInviteForm({ tenantId }: { tenantId: number }) {
  const [state, action] = useActionState(platformInviteAction, undefined);
  return (
    <form action={action} className="stack card">
      <FormMessage state={state} />
      <input type="hidden" name="tenantId" value={tenantId} />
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
          <select name="role" defaultValue="admin">
            <option value="admin">Admin</option>
            <option value="facilitator">Facilitator</option>
          </select>
        </label>
      </div>
      <div>
        <SubmitButton pendingText="Sending…">Send invitation</SubmitButton>
      </div>
    </form>
  );
}
