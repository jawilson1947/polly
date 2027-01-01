"use client";

import { useId, useRef, type ReactNode } from "react";
import { reopenSessionAction } from "./actions";

/** Reopens an ended session, after asking whether to keep its answers or clear the board. */
export function ReopenButton({ sessionId, code, className, children }: { sessionId: number; code: string; className: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const open = () => {
    form.current?.reset(); // always starts on the choice that loses nothing
    dialog.current?.showModal();
  };
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={open}>{children}</button>
      <dialog ref={dialog} className="confirm-dialog reopen-dialog" aria-labelledby={titleId}>
        {/* Close after the click has sent the form. */}
        <form ref={form} action={reopenSessionAction} onSubmit={() => setTimeout(() => dialog.current?.close(), 0)}>
          <h2 id={titleId}>Reopen session {code}</h2>
          <input type="hidden" name="sessionId" value={sessionId} />
          <label className="reopen-choice">
            <input type="radio" name="board" value="keep" defaultChecked />
            <strong>Leave everything as it is</strong>
            <span className="small muted">Keeps all the answers. People can add to or change them.</span>
          </label>
          <label className="reopen-choice">
            <input type="radio" name="board" value="clear" />
            <strong>Clear the board</strong>
            <span className="small muted">Permanently erases all the answers and starts from zero. People stay joined.</span>
          </label>
          <div className="row">
            <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="btn">Reopen</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
