"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  authHeaders,
  canReadDeckTheme,
  getActiveView,
  getCurrentSlideId,
  getTenantId,
  getToken,
  loadOffice,
  readDeckTheme,
  readSlideConfig,
  saveSlideConfig,
  setTenantId,
  setToken,
  signInWithDialog,
  type Look,
  type SlideConfig,
} from "@/lib/office";
import { builtInThemes, defaultTheme, resolveLook, themeVars, type StageTheme } from "@/lib/themes";
import { ThemedStage } from "@/components/live/ThemedStage";
import { useLiveSession } from "@/components/live/useLiveSession";
import { JoinStage, QuestionStage } from "@/components/live/Stage";
import { PollyLogo } from "@/components/Logo";

type Me = { user: { name: string | null; email: string }; tenants: Array<{ id: number; name: string }>; currentTenantId: number | null };
type PollSummary = { id: number; name: string; questionCount: number };
type PollDetail = { id: number; name: string; questions: Array<{ number: number; prompt: string; answerType: string }> };

/**
 * The Polly box on a PowerPoint slide.
 *  - While editing slides: a setup panel (sign in, pick a poll, pick what this slide shows).
 *  - During the slideshow: the live join screen or question, opened automatically when the slide appears.
 */
export function AddinApp() {
  const [ready, setReady] = useState<"loading" | "office" | "browser">("loading");
  const [view, setView] = useState<"edit" | "read">("edit");
  const [config, setConfig] = useState<SlideConfig | null>(null);

  useEffect(() => {
    (async () => {
      const inOffice = await loadOffice();
      if (!inOffice) return setReady("browser");
      setConfig(readSlideConfig());
      setView(await getActiveView());
      try {
        Office.context.document.addHandlerAsync(Office.EventType.ActiveViewChanged, (e: { activeView: string }) => {
          setView(e.activeView === "read" ? "read" : "edit");
          setConfig(readSlideConfig());
        });
      } catch {}
      setReady("office");
    })();
  }, []);

  if (ready === "loading") return <div className="addin-msg">Loading Polly…</div>;
  if (ready === "browser") {
    return (
      <div className="addin-msg">
        <PollyLogo size={22} />
        <strong>Polly for PowerPoint</strong>
        <p>Open this inside PowerPoint: Insert → Add-ins → Polly Live Poll.</p>
      </div>
    );
  }
  return view === "read" ? <ShowView config={config} /> : <EditPanel config={config} onSaved={setConfig} />;
}

// ---------------------------------------------------------------------------
// Edit mode: set up the slide
// ---------------------------------------------------------------------------

function EditPanel({ config, onSaved }: { config: SlideConfig | null; onSaved: (c: SlideConfig) => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [authState, setAuthState] = useState<"checking" | "signed_out" | "signed_in">(getToken() ? "checking" : "signed_out");
  const [polls, setPolls] = useState<PollSummary[]>([]);
  const [pollId, setPollId] = useState<number | null>(config?.pollId ?? null);
  const [detail, setDetail] = useState<PollDetail | null>(null);
  const [role, setRole] = useState<string>(config ? (config.role === "join" ? "join" : `q${config.position}`) : "join");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const deckSupported = canReadDeckTheme();
  // New slides match the deck when this PowerPoint can read its design; slides set up
  // before themes existed keep Polly's look.
  const [look, setLook] = useState<Look>(config?.look ?? (config || !deckSupported ? "polly" : "deck"));
  const [deckTheme, setDeckTheme] = useState<StageTheme | null | "loading">(config?.deckTheme ?? null);

  const refreshDeckTheme = useCallback(async () => {
    setDeckTheme("loading");
    const t = await readDeckTheme();
    setDeckTheme(t);
    return t;
  }, []);
  useEffect(() => {
    if (look === "deck" && deckSupported) void refreshDeckTheme();
  }, [look, deckSupported, refreshDeckTheme]);

  const loadMe = useCallback(async () => {
    if (!getToken()) return setAuthState("signed_out");
    const r = await api<Me>("/api/addin/me");
    if (!r.ok) {
      if (r.status === 401) setToken(null);
      setAuthState("signed_out");
      if (r.code === "two_step_setup") setMessage({ kind: "error", text: r.error });
      return;
    }
    setMe(r.data);
    if (!getTenantId() && r.data.currentTenantId) setTenantId(String(r.data.currentTenantId));
    setAuthState("signed_in");
  }, []);

  const loadPolls = useCallback(async () => {
    const r = await api<{ polls: PollSummary[] }>("/api/addin/polls");
    if (r.ok) setPolls(r.data.polls);
    else setMessage({ kind: "error", text: r.error });
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);
  useEffect(() => {
    if (authState === "signed_in") void loadPolls();
  }, [authState, loadPolls]);
  useEffect(() => {
    if (!pollId || authState !== "signed_in") return setDetail(null);
    void api<PollDetail>(`/api/addin/polls/${pollId}`).then((r) => setDetail(r.ok ? r.data : null));
  }, [pollId, authState]);

  const signIn = async () => {
    setMessage(null);
    const token = await signInWithDialog();
    if (!token) return setMessage({ kind: "error", text: "Sign-in was cancelled or didn't finish." });
    setToken(token);
    setAuthState("checking");
    await loadMe();
  };
  const signOut = async () => {
    await api("/api/addin/signout", { method: "POST" });
    setToken(null);
    setTenantId(null);
    setMe(null);
    setAuthState("signed_out");
  };

  const save = async () => {
    if (!detail) return;
    setBusy(true);
    setMessage(null);
    const slideId = await getCurrentSlideId();
    // Read the deck's colors again at save time, in case the design changed.
    const captured = look === "deck" ? await refreshDeckTheme() : null;
    const cfg: SlideConfig = {
      pollId: detail.id,
      pollName: detail.name,
      role: role === "join" ? "join" : "question",
      position: role === "join" ? null : Number(role.slice(1)),
      slideId,
      look,
      deckTheme: look === "deck" ? captured ?? config?.deckTheme ?? null : null,
    };
    const ok = await saveSlideConfig(cfg);
    setBusy(false);
    if (ok) {
      onSaved(cfg);
      if (look === "deck" && !cfg.deckTheme) {
        setMessage({
          kind: "error",
          text: "Saved, but this version of PowerPoint can't share the deck's colors, so the slide uses Polly's look. Save again in a current version of PowerPoint for Windows to pick them up.",
        });
      } else {
        setMessage({ kind: "ok", text: "Saved. Start the slideshow to go live." });
      }
    } else {
      setMessage({ kind: "error", text: "Couldn't save to this presentation. Try again." });
    }
  };

  return (
    <div className="addin-panel">
      <div className="addin-head">
        <PollyLogo size={18} />
        {authState === "signed_in" && me && (
          <span className="addin-user">
            {me.user.name ?? me.user.email} · <button className="btn-link" onClick={signOut}>Sign out</button>
          </span>
        )}
      </div>

      {message && <p className={`alert ${message.kind === "ok" ? "alert-ok" : "alert-error"}`}>{message.text}</p>}

      {authState === "checking" && <p className="muted">Checking your sign-in…</p>}
      {authState === "signed_out" && (
        <div className="stack">
          <p className="muted">Sign in to your Polly account to choose a poll for this slide.</p>
          <div>
            <button className="btn" onClick={signIn}>Sign in to Polly</button>
          </div>
        </div>
      )}

      {authState === "signed_in" && me && (
        <div className="addin-form">
          {me.tenants.length > 1 && (
            <label>
              Organization
              <select
                value={getTenantId() ?? ""}
                onChange={(e) => {
                  setTenantId(e.target.value);
                  setPollId(null);
                  void loadPolls();
                }}
              >
                {me.tenants.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Poll
            <select value={pollId ?? ""} onChange={(e) => setPollId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Choose a poll…</option>
              {polls.map((p) => (
                <option key={p.id} value={p.id} disabled={p.questionCount === 0}>
                  {p.name} ({p.questionCount} {p.questionCount === 1 ? "question" : "questions"})
                </option>
              ))}
            </select>
          </label>
          {detail && (
            <label>
              This slide shows
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="join">Join screen (QR code and counter)</option>
                {detail.questions.map((q) => (
                  <option key={q.number} value={`q${q.number}`}>
                    Question {q.number}: {q.prompt.length > 60 ? q.prompt.slice(0, 57) + "…" : q.prompt}
                  </option>
                ))}
              </select>
            </label>
          )}
          {detail && (
            <label>
              Look
              <select value={look} onChange={(e) => setLook(e.target.value as Look)}>
                <option value="deck">Match this deck</option>
                {builtInThemes.map((t) => (
                  <option key={t.id} value={t.id}>Polly theme: {t.name}</option>
                ))}
              </select>
            </label>
          )}
          {detail && <LookPreview look={look} deckTheme={deckTheme} deckSupported={deckSupported} onRefresh={refreshDeckTheme} />}
          <div className="row">
            <button className="btn" onClick={save} disabled={!detail || busy}>{busy ? "Saving…" : "Save for this slide"}</button>
          </div>
          {config && (
            <p className="small muted">
              Currently: <strong>{config.pollName}</strong>, {config.role === "join" ? "join screen" : `question ${config.position}`}.
              {config.role === "question" && " It opens automatically when this slide appears in the slideshow and closes when you move on."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** A small sample of how the slide will look, with the deck's colors and title font. */
function LookPreview({ look, deckTheme, deckSupported, onRefresh }: { look: Look; deckTheme: StageTheme | null | "loading"; deckSupported: boolean; onRefresh: () => void }) {
  if (look === "deck" && deckTheme === "loading") return <p className="small muted">Reading this slide&apos;s design…</p>;
  const theme = look === "deck" ? (deckTheme as StageTheme | null) ?? defaultTheme : resolveLook(look, null);
  const fallback = look === "deck" && !deckTheme;
  return (
    <div className="look-preview-wrap">
      <div className="look-preview" style={themeVars(theme) as React.CSSProperties} aria-label="Preview of the slide's look">
        <span className="look-kicker">Question 1 of 3</span>
        <span className="look-title">How did today&apos;s session go?</span>
        <span className="look-row">
          <span className="look-num">42</span>
          <span className="look-muted">Yes · 68%</span>
          <span className="look-timer">12</span>
        </span>
      </div>
      <p className="small muted">
        {look !== "deck"
          ? "Polly's own colors."
          : fallback
            ? deckSupported
              ? "Couldn't read this slide's design, so Polly's look is shown."
              : "This version of PowerPoint can't share the deck's colors, so Polly's look is used."
            : `Colors from this slide's design${theme.font ? `, title font ${theme.font}` : ""}.`}
        {look === "deck" && deckSupported && (
          <>
            {" "}
            <button type="button" className="btn-link small" onClick={onRefresh}>Read again</button>
          </>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Slideshow: live view, opened automatically when this slide is shown
// ---------------------------------------------------------------------------

function ShowView({ config }: { config: SlideConfig | null }) {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const headers = useRef(authHeaders()).current;
  const onScreen = useOnScreen(config);
  // Until PowerPoint says otherwise, assume this slide is showing.
  const active = onScreen !== false;

  const theme = config ? resolveLook(config.look, config.deckTheme) : defaultTheme;

  // Find or start the session. PowerPoint may load every Polly slide at once, so slides that
  // aren't showing wait a random moment instead of all asking together.
  useEffect(() => {
    if (!config || sessionId) return;
    if (!getToken()) return setProblem("Sign in to Polly on this slide while editing, then start the slideshow again.");
    // The theme goes to the session so the presenter view can match the deck.
    // The join screen's slide sets it; question slides only fill it in if it's missing.
    const body = JSON.stringify({ theme: resolveLook(config.look, config.deckTheme), primary: config.role === "join" });
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const start = async (attempt: number) => {
      const r = await api<{ sessionId: number }>(`/api/addin/polls/${config.pollId}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (stopped) return;
      if (r.ok) {
        setRetrying(false);
        return setSessionId(r.data.sessionId);
      }
      if (r.status === 401) return setProblem("Your Polly sign-in has expired. Sign in again while editing.");
      if (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429) return setProblem(r.error);
      setRetrying(true);
      timer = setTimeout(() => void start(attempt + 1), Math.min(5000, 500 * 2 ** attempt));
    };
    timer = setTimeout(() => void start(0), active ? 0 : 1000 + Math.random() * 7000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [config, sessionId, active]);

  const live = useLiveSession(sessionId, headers, { active, countPeople: config?.role === "join" });
  useAutoOpen(config, sessionId, onScreen, live.control);

  if (!config) return <div className="addin-msg">Polly isn&apos;t set up on this slide yet. Choose a poll while editing.</div>;
  if (problem) return <div className="addin-msg">{problem}</div>;
  if (live.error === "deleted") return <div className="addin-msg">This session isn&apos;t available any more. Restart the slideshow to begin a new one.</div>;
  if (!sessionId || !live.state) return <div className="addin-msg">{retrying ? "No connection to Polly. Trying again…" : "Connecting to Polly…"}</div>;

  return (
    <ThemedStage theme={theme} className="addin-stage">
      {config.role === "join" ? <JoinStage live={live} compact /> : <QuestionStage live={live} position={config.position ?? 1} compact />}
    </ThemedStage>
  );
}

/** Whether the slideshow is on this slide: true, false, or null while PowerPoint hasn't said. */
function useOnScreen(config: SlideConfig | null): boolean | null {
  const [onScreen, setOnScreen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!config?.slideId) return;
    let stopped = false;
    let asked = 0;
    let answered = 0;
    const check = async () => {
      const mine = ++asked;
      const current = await getCurrentSlideId();
      // Ignore an answer that arrives after a newer one.
      if (stopped || current === null || mine < answered) return;
      answered = mine;
      setOnScreen(current === config.slideId);
    };
    void check();
    const stopTicking = everySecond(check);
    // Ask right away when PowerPoint shows this page, rather than at the next tick.
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      stopped = true;
      stopTicking();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [config]);
  return onScreen;
}

/**
 * Calls `fn` once a second. Browsers slow the timers of a page that has been hidden for a few
 * minutes to once a minute, which would make later slides in a long talk react late. Timers in
 * a worker aren't slowed, so the ticks come from there when possible.
 */
function everySecond(fn: () => void): () => void {
  const ms = 1000;
  let backup: ReturnType<typeof setInterval> | undefined;
  const useBackup = () => {
    backup ??= setInterval(fn, ms);
  };
  try {
    const src = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: "text/javascript" }));
    const worker = new Worker(src);
    worker.onmessage = fn;
    worker.onerror = useBackup;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(src);
      clearInterval(backup);
    };
  } catch {
    useBackup();
    return () => clearInterval(backup);
  }
}

/** How long a slide keeps asking when another question is in the way. */
const KEEP_ASKING_MS = 20_000;

/**
 * Opens this slide's question when the slide appears (its timer starts) and closes it when the
 * slideshow moves on. Each command is repeated until Polly confirms it, or until the slide changes
 * again. That's safe: opening a question that's already open doesn't restart its timer, and
 * closing never touches a question another slide has opened since.
 */
function useAutoOpen(config: SlideConfig | null, sessionId: number | null, onScreen: boolean | null, control: ReturnType<typeof useLiveSession>["control"]) {
  const visit = useRef(0);
  const position = config?.role === "question" ? config.position : null;

  useEffect(() => {
    if (!position || !sessionId || !onScreen) return;
    const slideShownAt = Date.now();
    const thisVisit = ++visit.current;
    let opened: number | null = null;
    let left = false;
    let timer: ReturnType<typeof setTimeout>;
    const again = (run: (attempt: number) => Promise<void>, attempt: number) => {
      timer = setTimeout(() => void run(attempt + 1), Math.min(3000, 400 * 2 ** attempt));
    };
    const close = async (attempt: number): Promise<void> => {
      // Stop if the presenter has come back to this slide.
      if (opened === null || visit.current !== thisVisit) return;
      const done = await control({ op: "close", onlyQuestionId: opened, slideShownAt });
      if (!done && attempt < 8) again(close, attempt);
    };
    const open = async (attempt: number): Promise<void> => {
      const u = await control({ op: "open", position, slideShownAt });
      const isOpen = u?.state.question?.number === position;
      if (isOpen) opened = u!.state.question!.id;
      // The slide changed while this was on its way.
      if (left) return void close(0);
      const givenUp = !!u && (u.state.status === "ended" || Date.now() - slideShownAt > KEEP_ASKING_MS);
      if (!isOpen && !givenUp) again(open, attempt);
    };
    void open(0);
    return () => {
      left = true;
      clearTimeout(timer);
      void close(0);
    };
  }, [position, sessionId, onScreen, control]);
}
