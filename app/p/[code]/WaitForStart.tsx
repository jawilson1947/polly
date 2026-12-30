"use client";

import { useEffect, useState } from "react";

const CHECK_MS = 5000;
/** People may open an emailed link days early, so slow down after a while. */
const SLOW_AFTER_MS = 30 * 60_000;
const SLOW_CHECK_MS = 30_000;

/** Waits for the poll to start, then goes to it. */
export function WaitForStart({ code, pollName }: { code: string; pollName: string }) {
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const began = Date.now();
    const check = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/p/${code}`);
          if (stopped) return;
          if (res.status === 404) return setDeleted(true);
          const { joinCode } = res.ok ? ((await res.json()) as { joinCode: string | null }) : { joinCode: null };
          if (stopped) return;
          if (joinCode) return window.location.replace(`/j/${joinCode}`);
        } catch {
          // Offline for a moment: try again below.
        }
      }
      if (stopped) return;
      const wait = Date.now() - began > SLOW_AFTER_MS ? SLOW_CHECK_MS : CHECK_MS;
      timer = setTimeout(check, wait * (0.8 + Math.random() * 0.4));
    };
    const onVisible = () => document.visibilityState === "visible" && check();
    timer = setTimeout(check, CHECK_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [code]);

  if (deleted) return <><h1>This poll was deleted</h1><p className="muted">Check with whoever sent you the link.</p></>;
  return (
    <div role="status">
      <p className="muted">{pollName}</p>
      <h1>This poll isn&apos;t running right now</h1>
      <p>Keep this page open and you&apos;ll join when it starts. You can also come back later with the same link or QR code.</p>
    </div>
  );
}
