"use client";

import { useEffect, useState } from "react";
import { useLiveSession } from "@/components/live/useLiveSession";
import { JoinStage, QuestionStage } from "@/components/live/Stage";
import { ThemedStage } from "@/components/live/ThemedStage";
import { defaultTheme } from "@/lib/themes";

/**
 * Full-screen view for the projector. Keyboard (and presentation clickers):
 *   → / Space / PageDown  close the open question, or open the next one
 *   ← / PageUp            reopen the previous question
 *   + / =                 add 15 seconds          Q  show or hide the join screen
 *   F                     full screen
 */
export function Presenter({ sessionId }: { sessionId: number }) {
  const live = useLiveSession(sessionId);
  const [showJoin, setShowJoin] = useState(false);
  const q = live.state?.question ?? null;
  const ended = live.state?.status === "ended";

  const forward = () => {
    if (ended) return;
    if (q && live.accepting) return void live.control({ op: "close" });
    const next = live.questions.find((x) => x.number === (q ? q.number + 1 : 1));
    if (next) {
      setShowJoin(false);
      void live.control({ op: "open", questionId: next.id });
    }
  };
  const back = () => {
    if (ended || !q) return;
    const prev = live.questions.find((x) => x.number === q.number - 1);
    if (prev) void live.control({ op: "open", questionId: prev.id });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        forward();
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        back();
      } else if (e.key === "+" || e.key === "=") {
        if (live.accepting && q?.timed) void live.control({ op: "addTime", seconds: 15 });
      } else if (e.key.toLowerCase() === "q") {
        setShowJoin((v) => !v);
      } else if (e.key.toLowerCase() === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (live.error === "deleted") return <div className="presenter"><p className="presenter-status">This session isn&apos;t available any more. It may have been deleted.</p></div>;
  if (!live.state) return <div className="presenter"><p className="presenter-status">Loading…</p></div>;

  return (
    <div className="presenter" style={{ background: (live.state.theme ?? defaultTheme).bg }}>
      {/* Uses the colors and title font saved from the PowerPoint deck, when there is one. */}
      <ThemedStage theme={live.state.theme}>
        {showJoin || (!q && !ended) ? <JoinStage live={live} /> : <QuestionStage live={live} />}
      </ThemedStage>
      {!live.liveConnected && <p className="presenter-status">Refreshing every 2 s</p>}
      <div className="presenter-bar">
        <button onClick={back} disabled={!q || q.number <= 1}>◀ Previous<kbd>←</kbd></button>
        <button onClick={forward} disabled={ended}>{q && live.accepting ? "Close voting" : "Next question"}<kbd>→</kbd></button>
        {q?.timed && live.accepting && <button onClick={() => live.control({ op: "addTime", seconds: 15 })}>+15 s<kbd>+</kbd></button>}
        <button onClick={() => setShowJoin((v) => !v)}>{showJoin ? "Hide" : "Show"} join screen<kbd>Q</kbd></button>
        <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>Full screen<kbd>F</kbd></button>
      </div>
    </div>
  );
}
