"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCountdown, usePolling, useRealtime } from "@/lib/use-realtime";
import { channels, EVENTS, isCurrentState, type LiveResults, type PublicState } from "@/lib/live-types";
import type { ConsoleUpdate, ControlCommand } from "@/lib/session-control";

export type SessionQuestion = { id: number; number: number; prompt: string; answerType: string; timerSeconds: number | null };

/**
 * Live data for one session, for the presenter and the PowerPoint add-in.
 * `headers` carries the add-in's Bearer token; the browser presenter uses its cookie.
 */
export function useLiveSession(sessionId: number | null, headers?: Record<string, string>, opts: { active?: boolean; countPeople?: boolean } = {}) {
  /** A slide that isn't on screen stays quiet: a 23-question deck shouldn't hold 23 live connections. */
  const active = opts.active ?? true;
  const countPeople = opts.countPeople ?? true;
  const [state, setState] = useState<PublicState | null>(null);
  const [results, setResults] = useState<LiveResults | null>(null);
  const [joined, setJoined] = useState(0);
  const [offset, setOffset] = useState(0);
  const [questions, setQuestions] = useState<SessionQuestion[]>([]);
  const [joinUrl, setJoinUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const headersRef = useRef(headers);
  headersRef.current = headers;
  const currentQ = useRef<number | null>(null);
  const shown = useRef<PublicState | null>(null);

  const applyState = useCallback((s: PublicState) => {
    if (!isCurrentState(shown.current, s)) return false;
    if (shown.current && shown.current.round !== s.round) setResults(null);
    shown.current = s;
    setOffset(s.serverNow - Date.now());
    setState(s);
    if ((s.question?.id ?? null) !== currentQ.current) {
      currentQ.current = s.question?.id ?? null;
      setResults(null);
    }
    return true;
  }, []);
  const applyUpdate = useCallback(
    (u: Partial<ConsoleUpdate> & { state: PublicState }) => {
      if (applyState(u.state) && u.results !== undefined) setResults(u.results);
      if (u.joined !== undefined) setJoined(u.joined);
    },
    [applyState],
  );

  const refresh = useCallback(
    async (full = false) => {
      if (!sessionId) return;
      try {
        const res = await fetch(`/api/sessions/${sessionId}/live${full ? "?full=1" : ""}`, { cache: "no-store", headers: headersRef.current });
        if (!res.ok) {
          setError(res.status === 401 ? "signed_out" : res.status === 404 ? "deleted" : "unavailable");
          return;
        }
        const data = await res.json();
        setError(null);
        applyUpdate(data);
        if (data.questions) setQuestions(data.questions);
        if (data.joinUrl) setJoinUrl(data.joinUrl);
      } catch {
        setError("offline");
      }
    },
    [sessionId, applyUpdate],
  );

  useEffect(() => {
    if (active) void refresh(true);
  }, [refresh, active]);

  const live = useRealtime({
    authUrl: sessionId && active ? `/api/realtime/token?host=1&session=${sessionId}` : null,
    authHeaders: headers,
    subscriptions: sessionId
      ? [
          { channel: channels.state(sessionId), event: EVENTS.state, onMessage: (d) => applyState(d as PublicState) },
          {
            channel: channels.results(sessionId),
            event: EVENTS.results,
            onMessage: (d) => {
              const r = d as LiveResults;
              if (r.sessionQuestionId === currentQ.current) setResults(r);
            },
          },
        ]
      : [],
    presenceChannel: sessionId && countPeople ? channels.state(sessionId) : undefined,
    watchPresence: true,
  });
  // Asks for the question list again if the first request for it failed.
  usePolling(() => void refresh(questions.length === 0), state?.status === "ended" ? 20_000 : live.connected ? 5000 : 2000, active && !!sessionId && error !== "deleted");

  const control = useCallback(
    async (cmd: ControlCommand) => {
      if (!sessionId) return null;
      try {
        const res = await fetch(`/api/sessions/${sessionId}/control`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(headersRef.current ?? {}) },
          body: JSON.stringify(cmd),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return null;
        const u = (await res.json()) as ConsoleUpdate;
        applyUpdate(u);
        return u;
      } catch {
        return null; // no connection: callers that need it try again
      }
    },
    [sessionId, applyUpdate],
  );

  const q = state?.question ?? null;
  const secondsLeft = useCountdown(q && !q.closed ? q.closesAt : null, offset);
  const accepting = !!q && !q.closed && (secondsLeft === null || secondsLeft > 0);

  // When a countdown reaches zero, lock the question (the server also refuses late answers on its own).
  const autoClosed = useRef<number | null>(null);
  useEffect(() => {
    if (active && q && q.timed && !q.closed && secondsLeft === 0 && autoClosed.current !== q.id) {
      autoClosed.current = q.id;
      void control({ op: "close", onlyIfExpired: true, onlyQuestionId: q.id });
    }
  }, [active, q, secondsLeft, control]);

  return {
    state,
    results,
    joined,
    connectedCount: live.presenceCount,
    liveConnected: live.connected,
    questions,
    joinUrl,
    secondsLeft,
    accepting,
    error,
    refresh,
    control,
  };
}

export type LiveSession = ReturnType<typeof useLiveSession>;
