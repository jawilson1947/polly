"use client";

import { switchTenantAction } from "./actions";

export function OrgSwitcher({ current, options }: { current: number; options: Array<{ tenantId: number; name: string }> }) {
  if (options.length <= 1) return <span className="muted">{options[0]?.name}</span>;
  return (
    <form action={switchTenantAction} className="org-switch">
      <label className="sr-only" htmlFor="org">Organization</label>
      <select id="org" name="tenantId" defaultValue={current} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        {options.map((o) => (
          <option key={o.tenantId} value={o.tenantId}>{o.name}</option>
        ))}
      </select>
      <noscript><button className="btn-secondary">Switch</button></noscript>
    </form>
  );
}
