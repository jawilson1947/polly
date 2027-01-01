"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useCountdown, usePolling, useRealtime } from "@/lib/use-realtime";
import { channels, EVENTS, isCurrentState, type AnswerType, type LiveResults, type PublicState } from "@/lib/live-types";
import { deleteSessionAction, sessionControlAction } from "../actions";
import { ConfirmButton } from "@/components/forms";
import { ReopenButton } from "../ReopenButton";
import { deleteSessionWarning, isDeletable } from "@/lib/session-delete";
import type { ConsoleUpdate } from "@/lib/session-control";
import { Results } from "@/components/live/Results";

type QuestionItem = { id: number; number: number; prompt: string; answerType: string; timerSeconds: number | null };

const TYPE_LABEL: Record<string, string> = { yes_no: "Yes / No", value_choice: "Choices", value_multi: "Pick several", value_text: "Typed" };

export function HostConsole({
  sessionId,
  joinUrl,
  qrSvg,
  questions,
  initial,
  canManage,
  startedAt,
}: {
  sessionId: number;
  joinUrl: string;
  qrSvg: string;
  questions: QuestionItem[];
  initial: ConsoleUpdate;
  /** Whether this person may delete the session or reopen it. */
  canManage: boolean;
  startedAt: number | null;
}) {
  const [gone, setGone] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const [state, setState] = useState<PublicState>(initial.state);
  const [results, setResults] = useState<LiveResults | null>(initial.results);
  const [joined, setJoined] = useState(initial.joined);
  const [offset, setOffset] = useState(initial.state.serverNow - Date.now());
  const [pending, startTransition] = useTransition();
  const autoClosedFor = useRef<number | null>(null);
  const [review, setReview] = useState<{ q: QuestionItem; results: LiveResults | null } | null>(null);
  const showReview = async (x: QuestionItem) => {
    const res = await fetch(`/api/sessions/${sessionId}/live?q=${x.id}`, { cache: "no-store" });
    if (res.ok) setReview({ q: x, results: (await res.json()).results });
    else if (res.status === 404) setGone(true);
  };

  const shown = useRef<PublicState>(initial.state);
  const applyState = useCallback((s: PublicState) => {
    if (!isCurrentState(shown.current, s)) return false;
    shown.current = s;
    setOffset(s.serverNow - Date.now());
    setState(s);
    setResults((r) => (r && s.question && r.sessionQuestionId === s.question.id ? r : null));
    return true;
  }, []);
  const applyResults = useCallback((r: LiveResults) => {
    setResults((cur) => (state.question && r.sessionQuestionId !== state.question.id ? cur : r));
  }, [state.question]);

  const apply = (u: ConsoleUpdate | null) => {
    if (!u) return;
    if (applyState(u.state)) setResults(u.results);
    setJoined(u.joined);
  };

  const live = useRealtime({
    authUrl: `/api/realtime/token?host=1&session=${sessionId}`,
    subscriptions: [
      { channel: channels.state(sessionId), event: EVENTS.state, onMessage: (d) => applyState(d as PublicState) },
      { channel: channels.results(sessionId), event: EVENTS.results, onMessage: (d) => applyResults(d as LiveResults) },
    ],
    presenceChannel: channels.state(sessionId),
    watchPresence: true,
  });

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/sessions/${sessionId}/live`, { cache: "no-store" });
    if (res.ok) apply(await res.json());
    else if (res.status === 404) setGone(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);
  // Without Ably, poll for results every 2 s; the joined count refreshes every 10 s either way.
  usePolling(refresh, state.status === "ended" ? 20_000 : live.connected ? 10_000 : 2000, !gone);

  const q = state.question;
  const secondsLeft = useCountdown(q && !q.closed ? q.closesAt : null, offset);
  const accepting = !!q && !q.closed && (secondsLeft === null || secondsLeft > 0);

  const run = (cmd: Parameters<typeof sessionControlAction>[1]) =>
    startTransition(async () => {
      const u = await sessionControlAction(sessionId, cmd);
      if (u) apply(u);
      else setGone(true);
    });

  // Ending goes straight to the API, so it works even while another command is still running.
  const end = async () => {
    setEnding(true);
    setEndError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "end" }),
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) apply(await res.json());
      else if (res.status === 404) setGone(true);
      else setEndError(res.status === 401 ? "You've been signed out. Sign in again, then end the session." : "The session couldn't be ended. Try again.");
    } catch {
      setEndError("The session couldn't be ended. Check your connection and try again.");
    } finally {
      setEnding(false);
    }
  };

  // When the countdown reaches zero, lock the question (the server also refuses late answers on its own).
  useEffect(() => {
    if (q && q.timed && !q.closed && secondsLeft === 0 && autoClosedFor.current !== q.id) {
      autoClosedFor.current = q.id;
      run({ op: "close", onlyIfExpired: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, q?.id, q?.closed]);

  const next = q ? questions.find((x) => x.number === q.number + 1) : questions[0];
  const ended = state.status === "ended";
  const counted = live.presenceCount;

  if (gone) {
    return (
      <div className="empty">
        <p>This session isn&apos;t available any more. It may have been deleted.</p>
        <p><a href="/admin">Back to polls</a></p>
      </div>
    );
  }

  return (
    <div className="console">
      <div className="page-head">
        <h1>{state.pollName}</h1>
        <div className="row">
          <a className="btn-secondary" href={`/present/${sessionId}`} target="_blank" rel="noopener">Open presenter view ↗</a>
          {/* Plain text once it's over: a red pill looked like a button. */}
          {ended ? (
            <span className="muted">Ended</span>
          ) : (
            <span className={`badge ${state.status === "live" ? "badge-ok" : ""}`}>{state.status === "live" ? "Live" : "Waiting to start"}</span>
          )}
          {ended && canManage && (
            <ReopenButton sessionId={sessionId} code={state.code} className="btn">Reopen session</ReopenButton>
          )}
          {!ended && (
            <ConfirmButton message="End this session? Participants will see that it has ended." onConfirm={() => void end()} busy={ending}>
              {ending ? "Ending…" : "End session"}
            </ConfirmButton>
          )}
          {canManage && isDeletable(state.status) && (
            <form action={deleteSessionAction}>
              <input type="hidden" name="sessionId" value={sessionId} />
              <ConfirmButton
                message={deleteSessionWarning({
                  code: state.code,
                  status: state.status,
                  startedAt: startedAt === null ? null : new Date(startedAt),
                  joined,
                  collectsNames: state.registrationMode !== "anonymous",
                })}
              >
                Delete session
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>

      {!canManage && isDeletable(state.status) && (
        <p className="small muted">Only an organization admin or the person who started this session can reopen or delete it.</p>
      )}
      {endError && !ended && <p className="alert alert-error" role="alert">{endError}</p>}

      <div className="console-grid">
        <aside className="card stack join-card">
          <div className="qr" dangerouslySetInnerHTML={{ __html: qrSvg }} aria-label="QR code to join" role="img" />
          <div className="center">
            <div className="join-code">{state.code}</div>
            <div className="small muted break">{joinUrl}</div>
          </div>
          <div className="counter">
            <div>
              <div className="counter-num" aria-live="polite">{counted ?? joined}</div>
              <div className="small muted">{counted !== null ? "connected now" : "joined"}</div>
            </div>
            {counted !== null && (
              <div>
                <div className="counter-num counter-secondary">{joined}</div>
                <div className="small muted">joined</div>
              </div>
            )}
          </div>
          <p className="small muted center">{live.connected ? "Live updates on" : "Live updates unavailable, refreshing every 2 seconds"}</p>
        </aside>

        <section className="stack">
          {q ? (
            <div className="card stack current-q">
              <div className="q-meta">
                <span className="muted small">Question {q.number} of {q.total}</span>
                {q.timed && accepting && secondsLeft !== null && (
                  <span className={`countdown countdown-lg ${secondsLeft <= 5 ? "countdown-low" : ""}`}>{secondsLeft}s</span>
                )}
                {!accepting && <span className="badge badge-warn">Closed</span>}
                {accepting && !q.timed && <span className="badge">Open, no timer</span>}
              </div>
              <h2 className="current-prompt">{q.prompt}</h2>
              <Results q={q} results={results} />
              {!ended && (
                <div className="row">
                  {accepting && q.timed && (
                    <>
                      <button className="btn-secondary" disabled={pending} onClick={() => run({ op: "addTime", seconds: 15 })}>+15 s</button>
                      <button className="btn-secondary" disabled={pending} onClick={() => run({ op: "addTime", seconds: 30 })}>+30 s</button>
                    </>
                  )}
                  {accepting && (
                    <button className="btn-secondary" disabled={pending} onClick={() => run({ op: "close" })}>
                      {q.timed ? "Close now" : "Close question"}
                    </button>
                  )}
                  {!accepting && next && (
                    <button className="btn" disabled={pending} onClick={() => run({ op: "open", questionId: next.id })}>
                      Next question →
                    </button>
                  )}
                  {!accepting && !next && <span className="muted small">That was the last question.</span>}
                </div>
              )}
            </div>
          ) : (
            <div className="card stack">
              <h2 className="current-prompt">{ended ? "Session ended" : state.status === "live" ? "No question open" : "Waiting room"}</h2>
              <p className="muted">
                {ended ? "Results are saved. Choose a question below to see its results." : state.status === "live" ? "Open any question from the list below, or show its slide in PowerPoint." : "Show the QR code or the code above. When people have joined, start the first question."}
              </p>
              {ended && review && (
                <div className="stack">
                  <h3 className="list-title">{review.q.number}. {review.q.prompt}</h3>
                  <Results
                    q={{ answerType: review.q.answerType as AnswerType }}
                    results={review.results}
                  />
                </div>
              )}
              {!ended && next && (
                <div>
                  <button className="btn" disabled={pending} onClick={() => run({ op: "open", questionId: next.id })}>
                    Start question 1
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="card">
            <h3 className="list-title">Questions</h3>
            <ol className="q-list">
              {questions.map((x) => {
                const current = q?.id === x.id;
                return (
                  <li key={x.id} className={current ? "q-current" : ""}>
                    <span className="grow">
                      <strong>{x.number}.</strong> {x.prompt}
                      <span className="small muted"> · {TYPE_LABEL[x.answerType]} · {x.timerSeconds ? `${x.timerSeconds} s` : "no timer"}</span>
                    </span>
                    {!ended && !current && (
                      <button className="btn-link small" disabled={pending} onClick={() => run({ op: "open", questionId: x.id })}>
                        Open
                      </button>
                    )}
                    {current && <span className="badge">{accepting ? "Open" : "Showing results"}</span>}
                    {ended && (
                      <button className="btn-link small" onClick={() => showReview(x)}>
                        Results
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      </div>
    </div>
  );
}
