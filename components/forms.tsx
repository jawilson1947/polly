"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

/** Result of a form action. `fields` refills inputs after an error (React resets forms after each submit). */
export type FormState = { error?: string; message?: string; fields?: Record<string, string> } | undefined;

export function SubmitButton({ children, pendingText, className }: { children: ReactNode; pendingText?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className ?? "btn"} disabled={pending} aria-disabled={pending}>
      {pending ? (pendingText ?? "Working…") : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) return <p className="alert alert-error" role="alert">{state.error}</p>;
  if (state.message) return <p className="alert alert-ok" role="status">{state.message}</p>;
  return null;
}

/** A submit button that asks for confirmation first. */
export function ConfirmButton({ children, message, className }: { children: ReactNode; message: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className ?? "btn-danger"}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
