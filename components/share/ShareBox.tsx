"use client";

import { useState } from "react";
import { fileName, flyerPdf, qrImage, shortLink } from "./draw";

/** Wide enough to scan from an email without filling the message. */
const EMAIL_WIDTH = 320;
/** Sharp when printed on a poster. */
const PRINT_WIDTH = 2000;

function save(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

export function ShareBox({ url, qrSvg, pollName, organization }: { url: string; qrSvg: string; pollName: string; organization: string }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done: string, failed: string) => {
    setBusy(true);
    setNote(null);
    try {
      await work();
      setNote({ ok: true, text: done });
    } catch {
      setNote({ ok: false, text: failed });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="share-grid">
      <div className="qr share-qr" role="img" aria-label={`QR code for ${shortLink(url)}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
      <div>
        <p className="share-link"><a href={url} target="_blank" rel="noreferrer">{shortLink(url)}</a></p>
        <div className="share-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => run(() => navigator.clipboard.writeText(url), "Link copied. Paste it into your email.", "The link couldn't be copied. Select it above and copy it.")}>Copy link</button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              // The image goes in as a promise because Safari only allows copying during the click itself.
              run(async () => navigator.clipboard.write([new ClipboardItem({ "image/png": qrImage(url, EMAIL_WIDTH) })]), "Image copied. Paste it into your email.", "This browser can't copy images. Use Download image, then attach or insert the file.")
            }
          >
            Copy image
          </button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(async () => save(await qrImage(url, PRINT_WIDTH), fileName(pollName, "QR code.png")), "Image downloaded.", "The image couldn't be made. Try again.")}>Download image</button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(async () => save(await flyerPdf({ url, pollName, organization }), fileName(pollName, "flyer.pdf")), "Flyer downloaded.", "The flyer couldn't be made. Try again.")}>Download flyer (PDF)</button>
        </div>
        <p role="status" className={note ? (note.ok ? "small share-ok" : "small share-bad") : "sr-only"}>{note?.text}</p>
        <ul className="small muted">
          <li>Send it ahead of time. It works every time you run this poll, until the poll is deleted.</li>
          <li>People who open it early wait, and join when you start.</li>
          <li>Anyone with the link can answer, even outside the room, but only while a question is open.</li>
        </ul>
      </div>
    </div>
  );
}
