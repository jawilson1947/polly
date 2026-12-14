"use client";

import { useEffect, useRef, useState } from "react";
import * as Ably from "ably";

type Subscription = { channel: string; event: string; onMessage: (data: unknown) => void };

/**
 * Connects to Ably with a token from `authUrl` and subscribes to the given channels.
 * `presenceChannel`: enter presence there (phones) or watch it (`watchPresence`, consoles).
 * Returns whether the live connection is up, so callers can fall back to polling.
 */
export function useRealtime(opts: {
  authUrl: string | null;
  subscriptions: Subscription[];
  presenceChannel?: string;
  enterPresence?: boolean;
  watchPresence?: boolean;
  /** Extra headers for the token request (the add-in sends its Bearer token). */
  authHeaders?: Record<string, string>;
}): { connected: boolean; presenceCount: number | null } {
  const [connected, setConnected] = useState(false);
  const [presenceCount, setPresenceCount] = useState<number | null>(null);
  // Keep the latest handlers without reconnecting on every render.
  const subsRef = useRef(opts.subscriptions);
  subsRef.current = opts.subscriptions;
  const headersRef = useRef(opts.authHeaders);
  headersRef.current = opts.authHeaders;
  const key = `${opts.authUrl}|${opts.subscriptions.map((s) => `${s.channel}:${s.event}`).join(",")}|${opts.presenceChannel}`;

  useEffect(() => {
    const authUrl = opts.authUrl;
    if (!authUrl) return;
    let closed = false;
    let client: Ably.Realtime | null = null;

    const fetchToken = async () => {
      const res = await fetch(authUrl, { cache: "no-store", headers: headersRef.current });
      if (!res.ok) throw new Error(`token ${res.status}`);
      return (await res.json()) as Ably.TokenRequest;
    };

    // Probe once: if real-time isn't configured (or this browser isn't allowed yet),
    // stay on polling instead of letting the client retry forever.
    fetchToken()
      .then((first) => {
        if (closed) return;
        let used = false;
        client = new Ably.Realtime({
          authCallback: (_params, cb) => {
            if (!used) {
              used = true;
              cb(null, first);
              return;
            }
            fetchToken().then((t) => cb(null, t), (err) => cb(String(err), null));
          },
          closeOnUnload: true,
        });
        client.connection.on((change) => {
          if (!closed) setConnected(change.current === "connected");
        });
        for (const [i, s] of opts.subscriptions.entries()) {
          client.channels
            .get(s.channel)
            .subscribe(s.event, (msg) => subsRef.current[i]?.onMessage(msg.data))
            .catch(() => {});
        }
        if (opts.presenceChannel) {
          const ch = client.channels.get(opts.presenceChannel);
          if (opts.enterPresence) ch.presence.enter().catch(() => {});
          if (opts.watchPresence) {
            const recount = async () => {
              try {
                const members = await ch.presence.get();
                if (!closed) setPresenceCount(new Set(members.map((m) => m.clientId)).size);
              } catch {
                /* the counter falls back to "joined" */
              }
            };
            ch.presence.subscribe(() => void recount()).catch(() => {});
            void recount();
          }
        }
      })
      .catch(() => {
        /* not configured or not allowed: callers poll instead */
      });

    return () => {
      closed = true;
      setConnected(false);
      client?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { connected, presenceCount };
}

/** Calls `fn` every `ms` while `active` is true and the page is visible. */
export function usePolling(fn: () => void, ms: number, active: boolean) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") fnRef.current();
    }, ms);
    return () => clearInterval(id);
  }, [ms, active]);
}

/** Seconds left until `closesAt` (server clock), updating several times a second. */
export function useCountdown(closesAt: number | null, serverOffsetMs: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (closesAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [closesAt]);
  if (closesAt === null) return null;
  return Math.max(0, Math.ceil((closesAt - (now + serverOffsetMs)) / 1000));
}
