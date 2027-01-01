"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCountdown, usePolling, useRealtime } from "@/lib/use-realtime";
import { channels, EVENTS, isCurrentState, type MyAnswer, type PublicState } from "@/lib/live-types";
import { PollyLogo } from "@/components/Logo";
import { InfoLink } from "@/components/site/InfoLink";

const STORAGE_KEY = "polly_device";

/** This browser's device ID, created once and kept in localStorage (the server also keeps it in a cookie). */
function getOrCreateDeviceId(): string | null {
  try {
    let id = localStorage.getItem(STORAGE_KEY);
    if (!id || !/^[A-Za-z0-9_-]{22}$/.test(id)) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      localStorage.setItem(STORAGE_KEY, id);
    }
    return id;
  } catch {
    return null; // storage blocked: the server's cookie still identifies the device
  }
}

type Status = "loading" | "register" | "ready" | "error";

export function PhoneApp({ code }: { code: string }) {
  const [status, setStatus] = useState<Status>("loading");
  const [state, setState] = useState<PublicState | null>(null);
  const [offset, setOffset] = useState(0);
  const [answer, setAnswer] = useState<MyAnswer>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const questionIdRef = useRef<number | null>(null);
  /** After the session ends, the thank-you message stays even if the session is deleted. */
  const endedRef = useRef(false);

  const shownRef = useRef<PublicState | null>(null);

  const applyState = useCallback((s: PublicState, a?: MyAnswer) => {
    const before = shownRef.current;
    if (!isCurrentState(before, s)) return;
    shownRef.current = s;
    setOffset(s.serverNow - Date.now());
    // A new question clears the previous answer and messages.
    if (s.question?.id !== questionIdRef.current) {
      questionIdRef.current = s.question?.id ?? null;
      setAnswer(a ?? null);
      setNotice(null);
      setError(null);
    } else if (before && before.round !== s.round) {
      // The facilitator cleared everyone's answers.
      setAnswer(a ?? null);
      setNotice(null);
      setError(null);
    } else if (a !== undefined) {
      setAnswer(a);
    }
    endedRef.current = s.status === "ended";
    setState(s);
  }, []);

  const join = useCallback(
    async (fields?: { name?: string; email?: string }) => {
      const stored = getOrCreateDeviceId();
      const res = await fetch(`/api/j/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: stored, ...fields }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (fields) return data.error as string;
        setError(data.error ?? "Something went wrong.");
        setStatus("error");
        return null;
      }
      try {
        localStorage.setItem(STORAGE_KEY, data.deviceId);
      } catch {}
      applyState(data.state, data.answer);
      setStatus(data.needsRegistration ? "register" : "ready");
      return null;
    },
    [code, applyState],
  );

  // A session that had ended was reopened: join again, which also covers someone who
  // first opened the page after it ended.
  const wasEnded = useRef(false);
  const [rejoins, setRejoins] = useState(0);
  useEffect(() => {
    if (!state) return;
    if (state.status === "ended") {
      wasEnded.current = true;
    } else if (wasEnded.current) {
      wasEnded.current = false;
      void join().then(() => setRejoins((n) => n + 1), () => { wasEnded.current = true; });
    }
  }, [state, join]);

  const joinedOnce = useRef(false);
  useEffect(() => {
    if (joinedOnce.current) return;
    joinedOnce.current = true;
    void join();
  }, [join]);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/j/${code}/state`, { cache: "no-store" }).catch(() => null);
    if (!res) return; // no signal for a moment: the next check tries again
    if (res.ok) {
      const data = await res.json();
      applyState(data.state, data.answer);
    } else if (res.status === 404 && !endedRef.current) {
      setError("This session is no longer available.");
      setStatus("error");
    }
  }, [code, applyState]);

  const live = useRealtime({
    authUrl: status === "ready" ? `/api/realtime/token?code=${code}${rejoins ? `&again=${rejoins}` : ""}` : null,
    subscriptions: state ? [{ channel: channels.state(state.sessionId), event: EVENTS.state, onMessage: (d) => applyState(d as PublicState) }] : [],
    presenceChannel: state ? channels.state(state.sessionId) : undefined,
    enterPresence: true,
  });
  // Without a live connection (or while reconnecting), check every 3 seconds.
  usePolling(refresh, 3000, status === "ready" && !live.connected);
  // A live message can still go missing. Every few seconds, check that this phone has the latest
  // change; the answer is the same for everyone, so it's a small shared request.
  const verify = useCallback(async () => {
    const res = await fetch(`/api/j/${code}/version`).catch(() => null);
    if (!res) return;
    if (res.status === 404) return void refresh();
    const latest = res.ok ? ((await res.json().catch(() => null)) as { version?: number } | null)?.version : undefined;
    if (latest !== undefined && latest > (shownRef.current?.version ?? 0)) void refresh();
  }, [code, refresh]);
  usePolling(verify, 4000, status === "ready" && live.connected && state?.status !== "ended");
  // An ended session may be reopened. Check now and then, in case the live message doesn't arrive.
  usePolling(verify, 20_000, status === "ready" && state?.status === "ended");
  // Catch up whenever the live connection (re)opens or the phone wakes up.
  useEffect(() => {
    if (live.connected) void refresh();
  }, [live.connected, refresh]);
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const q = state?.question ?? null;
  const secondsLeft = useCountdown(q && !q.closed ? q.closesAt : null, offset);
  const open = !!q && !q.closed && (secondsLeft === null || secondsLeft > 0);

  async function submit(body: { yesNo?: boolean; optionId?: number; optionIds?: number[]; value?: string }) {
    if (!q) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/j/${code}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, ...body }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Your answer wasn't saved. Try again.");
        if (data.code === "closed" || data.code === "not_current") void refresh();
        if (data.code === "needs_registration" || data.code === "not_joined") void join();
        return;
      }
      const hadAnswer = answer !== null;
      setAnswer(data.answer);
      setNotice(hadAnswer && data.changed ? "Answer updated" : "Answer received");
    } catch {
      setError("No connection. Check your signal and try again.");
    } finally {
      setSending(false);
    }
  }

  if (status === "loading") return <main className="phone-card"><p className="muted">Joining…</p></main>;
  if (status === "error") return <main className="phone-card"><p className="brand"><PollyLogo size={22} /></p><h1>Can&apos;t join</h1><p className="muted">{error}</p></main>;
  if (status === "register" && state) return <RegisterForm state={state} onSubmit={join} />;
  if (!state) return null;

  return (
    <main className="phone-card">
      <div className="phone-top">
        <span className="brand"><PollyLogo size={20} /></span>
        <span className="muted small">{state.pollName}</span>
      </div>

      {state.status === "ended" ? (
        <div className="phone-center">
          <h1>Thanks for taking part!</h1>
          <p className="muted">This session has ended.</p>
        </div>
      ) : !q ? (
        <div className="phone-center">
          <h1>You&apos;re in</h1>
          <p className="muted">Questions will appear here when the facilitator starts them.</p>
          <div className="pulse" aria-hidden />
        </div>
      ) : (
        <section className="stack">
          <div className="q-meta">
            <span className="muted small">Question {q.number} of {q.total}</span>
            {q.timed && open && secondsLeft !== null && (
              <span className={`countdown ${secondsLeft <= 5 ? "countdown-low" : ""}`} aria-live="polite">{secondsLeft}s</span>
            )}
          </div>
          <h1 className="q-prompt">{q.prompt}</h1>

          {q.answerType === "yes_no" && (
            <div className="choice-list">
              {[
                { v: true, label: "Yes" },
                { v: false, label: "No" },
              ].map((c) => (
                <button
                  key={c.label}
                  className={`choice ${answer?.yesNo === c.v ? "choice-selected" : ""}`}
                  disabled={!open || sending}
                  aria-pressed={answer?.yesNo === c.v}
                  onClick={() => submit({ yesNo: c.v })}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {q.answerType === "value_choice" && (
            <div className="choice-list">
              {q.options.map((o) => (
                <button
                  key={o.id}
                  className={`choice ${answer?.optionId === o.id ? "choice-selected" : ""}`}
                  disabled={!open || sending}
                  aria-pressed={answer?.optionId === o.id}
                  onClick={() => submit({ optionId: o.id })}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}

          {q.answerType === "value_multi" && (
            <MultiAnswer key={`${q.id}-${state.round ?? 0}`} q={q} answer={answer} disabled={!open || sending} onSubmit={(optionIds) => submit({ optionIds })} />
          )}

          {q.answerType === "value_text" && <TypedAnswer key={`${q.id}-${state.round ?? 0}`} q={q} answer={answer} disabled={!open || sending} onSubmit={(value) => submit({ value })} />}

          {error && <p className="alert alert-error" role="alert">{error}</p>}
          {!open ? (
            <p className="phone-status">{answer ? "Time's up. Your answer was counted." : "Time's up. Answers are closed."}</p>
          ) : (
            notice && (
              <p className="phone-status phone-status-ok" role="status">
                {notice}
                {q.answerType === "value_multi" ? ". Change your picks and tap Update answer." : q.answerType !== "value_text" ? ". Tap another option to change it." : ""}
              </p>
            )
          )}
        </section>
      )}
      {!live.connected && state.status !== "ended" && <p className="small muted center">Reconnecting… updates may be delayed a few seconds.</p>}
    </main>
  );
}

/** Pick several: tick choices, then send them together. */
function MultiAnswer({
  q,
  answer,
  disabled,
  onSubmit,
}: {
  q: NonNullable<PublicState["question"]>;
  answer: MyAnswer;
  disabled: boolean;
  onSubmit: (optionIds: number[]) => void;
}) {
  const [picked, setPicked] = useState<number[]>(answer?.optionIds ?? []);
  const sent = answer?.optionIds ?? null;
  const max = q.maxPicks;
  const full = max !== null && picked.length >= max;
  const unchanged = sent !== null && sent.length === picked.length && sent.every((id) => picked.includes(id));
  const toggle = (id: number) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : full ? p : [...p, id]));
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (picked.length > 0) onSubmit([...picked].sort((a, b) => a - b));
      }}
    >
      <p className="small muted multi-hint">{max !== null ? `Pick up to ${max}.` : "Pick all that apply."}</p>
      <div className="choice-list" role="group" aria-label="Choices">
        {q.options.map((o) => {
          const on = picked.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              role="checkbox"
              aria-checked={on}
              className={`choice choice-multi ${on ? "choice-selected" : ""}`}
              disabled={disabled || (!on && full)}
              onClick={() => toggle(o.id)}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      <button className="btn btn-big" disabled={disabled || picked.length === 0 || unchanged}>
        {sent ? "Update answer" : "Submit"}
      </button>
    </form>
  );
}

function TypedAnswer({
  q,
  answer,
  disabled,
  onSubmit,
}: {
  q: NonNullable<PublicState["question"]>;
  answer: MyAnswer;
  disabled: boolean;
  onSubmit: (v: string) => void;
}) {
  const [value, setValue] = useState(answer?.value ?? "");
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value);
      }}
    >
      <input
        className="typed-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={q.maxLength}
        inputMode={q.numericOnly ? "decimal" : "text"}
        placeholder={q.numericOnly ? "Enter a number" : "Type your answer"}
        disabled={disabled}
        aria-label="Your answer"
      />
      <button className="btn btn-big" disabled={disabled || !value.trim()}>{answer ? "Update answer" : "Send"}</button>
    </form>
  );
}

function RegisterForm({ state, onSubmit }: { state: PublicState; onSubmit: (f: { name: string; email?: string }) => Promise<string | null> }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const askEmail = state.registrationMode === "name_email" || state.registrationMode === "verified";
  return (
    <main className="phone-card">
      <p className="brand"><PollyLogo size={22} /></p>
      <h1>{state.pollName}</h1>
      <p className="muted">Enter your details to take part.</p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await onSubmit({ name, email: askEmail ? email : undefined });
          setBusy(false);
          setError(err);
        }}
      >
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <label>
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} autoComplete="name" />
        </label>
        {askEmail && (
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="email" />
          </label>
        )}
        <button className="btn btn-big" disabled={busy}>{busy ? "Joining…" : "Join"}</button>
        <div className="small muted">The organization running this poll can see your answers along with the details you enter here. <InfoLink id="privacy">Read about privacy</InfoLink></div>
      </form>
    </main>
  );
}
