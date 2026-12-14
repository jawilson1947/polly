import "server-only";
import { headers } from "next/headers";
import { serverEnv } from "@/lib/env";

/**
 * Base URL for links in emails. Production always uses APP_URL so a forged Host
 * header can't redirect reset links; local development uses the request's host.
 */
export async function appBaseUrl(): Promise<string> {
  if (process.env.NODE_ENV !== "production") {
    const h = await headers();
    const host = h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
  }
  return serverEnv().APP_URL.replace(/\/$/, "");
}
