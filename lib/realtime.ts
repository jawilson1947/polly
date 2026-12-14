import "server-only";
import Ably from "ably";
import { serverEnv } from "@/lib/env";

let client: Ably.Rest | undefined;

/** Server-side Ably client, or null when ABLY_API_KEY isn't configured yet. */
export function ablyRest(): Ably.Rest | null {
  const key = serverEnv().ABLY_API_KEY;
  if (!key) return null;
  client ??= new Ably.Rest({ key });
  return client;
}

/** Channel name for a live session. */
export const sessionChannel = (sessionId: number | string) => `session:${sessionId}`;
