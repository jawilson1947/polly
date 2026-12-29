import "server-only";
import Ably from "ably";
import { serverEnv } from "@/lib/env";

let client: Ably.Rest | undefined;

/** Server-side Ably client, or null when ABLY_API_KEY isn't configured yet. */
export function ablyRest(): Ably.Rest | null {
  const key = serverEnv().ABLY_API_KEY;
  if (!key) return null;
  // Short limits: if Ably is slow, the facilitator's buttons must not wait on it.
  client ??= new Ably.Rest({ key, httpRequestTimeout: 3000, httpMaxRetryDuration: 4000, httpMaxRetryCount: 1 });
  return client;
}

/** Channel name for a live session. */
export const sessionChannel = (sessionId: number | string) => `session:${sessionId}`;
