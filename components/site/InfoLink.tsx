"use client";

import { useId, useRef, useState } from "react";
import { INFO, type InfoId } from "./info";

/**
 * A link that opens its text in a pop-up over the current page. It's a real link too, so
 * opening it in a new tab, sharing it or using it without JavaScript goes to the full page.
 */
export function InfoLink({ id, children }: { id: InfoId; children?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const titleId = useId();
  const { label, title, body: Body } = INFO[id];
  const close = () => dialog.current?.close();
  return (
    <>
      <a
        href={`/${id}`}
        aria-haspopup="dialog"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          setOpened(true);
          dialog.current?.showModal();
          dialog.current?.querySelector(".info-body")?.scrollTo(0, 0);
        }}
      >
        {children ?? label}
      </a>
      {/* A click on the dialog itself, not its contents, is a click on the backdrop. */}
      <dialog ref={dialog} className="info-dialog" aria-labelledby={titleId} onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="info-box">
          <div className="info-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="btn-secondary" onClick={close}>Close</button>
          </div>
          <div className="info-body info-text" tabIndex={0} role="region" aria-labelledby={titleId}>{opened && <Body />}</div>
        </div>
      </dialog>
    </>
  );
}
