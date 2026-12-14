"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/forms";
import { confirmSetupAction } from "../actions";

export function SetupForm({ continueHref }: { continueHref: string }) {
  const [state, action] = useActionState(confirmSetupAction, undefined);
  const [saved, setSaved] = useState(false);

  if (state?.codes) {
    const text = `Polly recovery codes\nEach code works once.\n\n${state.codes.join("\n")}\n`;
    return (
      <div className="stack">
        <p className="alert alert-ok">Two-step sign-in is on.</p>
        <h2 className="h2-tight">Save your recovery codes</h2>
        <p className="small muted">If you lose your phone, each of these codes lets you sign in once. Keep them somewhere safe, such as a password manager. They won&apos;t be shown again.</p>
        <ul className="recovery-codes">
          {state.codes.map((c) => (
            <li key={c}><code>{c}</code></li>
          ))}
        </ul>
        <div className="row">
          <a className="btn-secondary" download="polly-recovery-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>Download</a>
          <button type="button" className="btn-secondary" onClick={() => navigator.clipboard?.writeText(text)}>Copy</button>
        </div>
        <label className="check">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          I&apos;ve saved my recovery codes
        </label>
        {saved ? <Link className="btn" href={continueHref}>Continue</Link> : <span className="btn" aria-disabled style={{ opacity: 0.5 }}>Continue</span>}
      </div>
    );
  }

  return (
    <form action={action} className="stack">
      {state?.error && <p className="alert alert-error" role="alert">{state.error}</p>}
      <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" className="code-input" aria-label="6-digit code" />
      <SubmitButton pendingText="Checking…">Turn on two-step sign-in</SubmitButton>
    </form>
  );
}
