"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  authHeaders,
  getActiveView,
  getCurrentSlideId,
  getTenantId,
  getToken,
  loadOffice,
  readSlideConfig,
  saveSlideConfig,
  setTenantId,
  setToken,
  signInWithDialog,
  type SlideConfig,
} from "@/lib/office";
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
    const cfg: SlideConfig = {
      pollId: detail.id,
      pollName: detail.name,
      role: role === "join" ? "join" : "question",
      position: role === "join" ? null : Number(role.slice(1)),
      slideId,
    };
    const ok = await saveSlideConfig(cfg);
    setBusy(false);
    if (ok) {
      onSaved(cfg);
      setMessage({ kind: "ok", text: "Saved. Start the slideshow to go live." });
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

// ---------------------------------------------------------------------------
// Slideshow: live view, opened automatically when this slide is shown
// ---------------------------------------------------------------------------

function ShowView({ config }: { config: SlideConfig | null }) {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const headers = useRef(authHeaders()).current;

  useEffect(() => {
    if (!config) return;
    if (!getToken()) return setProblem("Sign in to Polly on this slide while editing, then start the slideshow again.");
    void api<{ sessionId: number }>(`/api/addin/polls/${config.pollId}/session`, { method: "POST" }).then((r) => {
      if (r.ok) setSessionId(r.data.sessionId);
      else setProblem(r.status === 401 ? "Your Polly sign-in has expired. Sign in again while editing." : r.error);
    });
  }, [config]);

  const live = useLiveSession(sessionId, headers);
  useAutoOpen(config, live);

  if (!config) return <div className="addin-msg">Polly isn&apos;t set up on this slide yet. Choose a poll while editing.</div>;
  if (problem) return <div className="addin-msg">{problem}</div>;
  if (!sessionId || !live.state) return <div className="addin-msg">Connecting to Polly…</div>;

  return (
    <div className="stage-host addin-stage">
      {config.role === "join" ? <JoinStage live={live} compact /> : <QuestionStage live={live} position={config.position ?? 1} compact />}
    </div>
  );
}

/**
 * Watches which slide the slideshow is on. When this slide appears, its question opens
 * (timer starts); when the slideshow moves to a slide without Polly, the question closes.
 * Moving to another Polly question slide closes this one automatically when that one opens.
 */
function useAutoOpen(config: SlideConfig | null, live: ReturnType<typeof useLiveSession>) {
  const wasVisible = useRef(false);
  const liveRef = useRef(live);
  liveRef.current = live;

  useEffect(() => {
    if (!config || config.role !== "question" || !config.slideId || !live.state) return;
    let stopped = false;

    const tick = async () => {
      const current = await getCurrentSlideId();
      if (stopped || current === null) return;
      const visible = current === config.slideId;
      const l = liveRef.current;
      const sq = l.questions.find((q) => q.number === config.position);
      if (!sq || !l.state || l.state.status === "ended") return;
      const isCurrent = l.state.question?.id === sq.id;
      if (visible && !wasVisible.current) {
        wasVisible.current = true;
        // Open it unless it's already the open question (e.g. the add-in reloaded mid-question).
        if (!isCurrent || l.state.question?.closed) await l.control({ op: "open", questionId: sq.id });
      } else if (!visible && wasVisible.current) {
        wasVisible.current = false;
        if (isCurrent && l.accepting) await l.control({ op: "close", onlyQuestionId: sq.id });
      }
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // Re-run once the question list has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, live.state?.sessionId, live.questions.length]);
}
