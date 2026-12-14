"use client";

import { useEffect, useState } from "react";
import { loadOffice } from "@/lib/office";
import { createAddinTokenAction } from "../actions";

export function CompleteSignIn({ name }: { name: string }) {
  const [status, setStatus] = useState<"working" | "done" | "outside">("working");
  useEffect(() => {
    (async () => {
      const inOffice = await loadOffice();
      if (!inOffice || !Office.context.ui?.messageParent) {
        setStatus("outside");
        return;
      }
      const token = await createAddinTokenAction();
      Office.context.ui.messageParent(JSON.stringify({ type: "polly-token", token }));
      setStatus("done");
    })();
  }, []);
  return (
    <>
      <h1>Signed in</h1>
      <p className="muted">
        {status === "outside"
          ? `You're signed in as ${name}. Open this page from the Polly box in PowerPoint to connect it.`
          : status === "done"
            ? "You can close this window and return to PowerPoint."
            : `Connecting PowerPoint to ${name}'s account…`}
      </p>
    </>
  );
}
