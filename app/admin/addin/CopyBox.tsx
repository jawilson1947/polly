"use client";

import { useState } from "react";

/** Read-only text with a Copy button. */
export function CopyBox({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="copy-box">
      <textarea readOnly value={text} rows={Math.min(16, text.split("\n").length + 1)} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn-secondary" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
    </div>
  );
}
