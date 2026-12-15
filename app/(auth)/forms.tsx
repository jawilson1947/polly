"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/forms";
import { PasswordInput } from "@/components/PasswordInput";
import { acceptInviteAction, forgotPasswordAction, loginAction, resetPasswordAction, verifySecondFactorAction } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="stack">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required autoFocus defaultValue={state?.fields?.email} key={state?.fields?.email} />
      </label>
      <label>
        Password
        <PasswordInput name="password" autoComplete="current-password" required />
      </label>
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
      <p className="small"><Link href="/forgot-password">Forgot your password?</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState(forgotPasswordAction, undefined);
  return (
    <form action={action} className="stack">
      <FormMessage state={state} />
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required autoFocus />
      </label>
      <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
      <p className="small"><Link href="/login">Back to sign in</Link></p>
    </form>
  );
}

function PasswordFields() {
  return (
    <>
      <label>
        <span>New password <span className="hint">(at least 12 characters)</span></span>
        <PasswordInput name="password" autoComplete="new-password" minLength={12} required />
      </label>
      <label>
        Confirm password
        <PasswordInput name="confirm" autoComplete="new-password" minLength={12} required />
      </label>
    </>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, undefined);
  return (
    <form action={action} className="stack">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <PasswordFields />
      <SubmitButton pendingText="Saving…">Save password and sign in</SubmitButton>
    </form>
  );
}

export function AcceptInviteForm({ token, email, name }: { token: string; email: string; name: string }) {
  const [state, action] = useActionState(acceptInviteAction, undefined);
  return (
    <form action={action} className="stack">
      <FormMessage state={state} />
      <input type="hidden" name="token" value={token} />
      <label>
        Email
        <input type="email" value={email} readOnly disabled />
      </label>
      <label>
        Your name
        <input name="name" defaultValue={state?.fields?.name ?? name} autoComplete="name" required maxLength={200} />
      </label>
      <PasswordFields />
      <SubmitButton pendingText="Saving…">Create account and sign in</SubmitButton>
    </form>
  );
}

export function VerifyForm() {
  const [state, action] = useActionState(verifySecondFactorAction, undefined);
  return (
    <form action={action} className="stack">
      <FormMessage state={state} />
      <label>
        Code
        <input
          name="code"
          required
          autoFocus
          autoComplete="one-time-code"
          inputMode="text"
          maxLength={20}
          placeholder="123456"
          className="code-input"
        />
      </label>
      <SubmitButton pendingText="Checking…">Verify</SubmitButton>
      <p className="small"><Link href="/login">Start over</Link></p>
    </form>
  );
}
