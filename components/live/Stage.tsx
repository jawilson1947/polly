"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Results } from "./Results";
import type { LiveSession } from "./useLiveSession";
import { PollyLogo } from "@/components/Logo";

/** Join screen: QR code, code, address and the participant counter. */
export function JoinStage({ live, compact = false }: { live: LiveSession; compact?: boolean }) {
  const [svg, setSvg] = useState<string>("");
  useEffect(() => {
    if (!live.joinUrl) return;
    QRCode.toString(live.joinUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then(setSvg, () => setSvg(""));
  }, [live.joinUrl]);
  const host = live.joinUrl ? live.joinUrl.replace(/^https?:\/\//, "").replace(/\/j\/.*$/, "") : "";
  const count = live.connectedCount ?? live.joined;
  return (
    <div className={`stage stage-join ${compact ? "stage-compact" : ""}`}>
      <div className="stage-qr" dangerouslySetInnerHTML={{ __html: svg }} role="img" aria-label="QR code to join" />
      <div className="stage-join-text">
        <span className="stage-logo"><PollyLogo size={28} /></span>
        <p className="stage-kicker">Join the poll</p>
        <p className="stage-instructions">Scan the code, or go to <strong>{host}/j</strong> and enter</p>
        <p className="stage-code">{live.state?.code}</p>
        <p className="stage-count" aria-live="polite">
          <strong>{count}</strong> {count === 1 ? "person" : "people"} joined
        </p>
      </div>
    </div>
  );
}

/** One question on stage: prompt, countdown and live totals. `position` pins a slide to a specific question. */
export function QuestionStage({ live, position, compact = false }: { live: LiveSession; position?: number; compact?: boolean }) {
  const q = live.state?.question ?? null;
  const showing = q && (position === undefined || q.number === position);
  const planned = position !== undefined ? live.questions.find((x) => x.number === position) : undefined;

  if (!showing) {
    return (
      <div className={`stage stage-waiting ${compact ? "stage-compact" : ""}`}>
        <p className="stage-kicker">Question {position ?? ""}</p>
        <h1 className="stage-prompt">{planned?.prompt ?? "Waiting for the next question"}</h1>
        <p className="stage-footnote">{live.state?.status === "ended" ? "This session has ended." : "Opens when this slide is shown."}</p>
      </div>
    );
  }
  const low = live.secondsLeft !== null && live.secondsLeft <= 5;
  return (
    <div className={`stage stage-question ${compact ? "stage-compact" : ""}`}>
      <div className="stage-top">
        <span className="stage-kicker">Question {q.number} of {q.total}</span>
        {q.timed && live.accepting && live.secondsLeft !== null && (
          <span className={`stage-countdown ${low ? "stage-countdown-low" : ""}`} aria-live="polite">{live.secondsLeft}</span>
        )}
        {!live.accepting && <span className="stage-closed">Voting closed</span>}
      </div>
      <h1 className="stage-prompt">{q.prompt}</h1>
      <Results q={q} results={live.results} size="stage" />
      <p className="stage-join-hint">Join at {live.joinUrl?.replace(/^https?:\/\//, "")}</p>
    </div>
  );
}
