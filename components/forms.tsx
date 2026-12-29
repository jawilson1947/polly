"use client";

import { useFormStatus } from "react-dom";
import { useId, useRef, type ReactNode } from "react";

/** Result of a form action. `fields` refills inputs after an error (React resets forms after each submit). */
export type FormState = { error?: string; message?: string; fields?: Record<string, string> } | undefined;

export function SubmitButton({ children, pendingText, className, name, value }: { children: ReactNode; pendingText?: string; className?: string; name?: string; value?: string }) {
  const { pending, data } = useFormStatus();
  // With several submit buttons in a form, only the one clicked shows the pending text.
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button type="submit" name={name} value={value} className={className ?? "btn"} disabled={pending} aria-disabled={pending}>
      {mine ? (pendingText ?? "Working…") : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) return <p className="alert alert-error" role="alert">{state.error}</p>;
  if (state.message) return <p className="alert alert-ok" role="status">{state.message}</p>;
  return null;
}

/**
 * A button that asks for confirmation in the page. (Browsers can silently block
 * window.confirm, which makes a button look dead.) Without `onConfirm`, confirming
 * submits the surrounding form.
 */
export function ConfirmButton({
  children,
  message,
  className,
  onConfirm,
  busy = false,
}: {
  children: ReactNode;
  message: string;
  className?: string;
  onConfirm?: () => void;
  busy?: boolean;
}) {
  const { pending } = useFormStatus();
  const dialog = useRef<HTMLDialogElement>(null);
  const messageId = useId();
  const disabled = pending || busy;
  const close = () => dialog.current?.close();
  return (
    <>
      <button type="button" className={className ?? "btn-danger"} disabled={disabled} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        {children}
      </button>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby={messageId}>
        <p id={messageId}>{message}</p>
        <div className="row">
          <button type="button" className="btn-secondary" onClick={close}>Cancel</button>
          <button
            type={onConfirm ? "button" : "submit"}
            className="btn-danger"
            disabled={disabled}
            onClick={() => {
              onConfirm?.();
              // Close after the click has submitted the form.
              setTimeout(close, 0);
            }}
          >
            {children}
          </button>
        </div>
      </dialog>
    </>
  );
}
