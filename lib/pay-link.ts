import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * The forwardable payment link. It's signed instead of stored, so an admin can see it any
 * time and a copy of the database doesn't reveal it. Raising the organization's
 * payLinkVersion makes the old link stop working.
 */
function sign(tenantId: number, version: number): Buffer {
  const secret = serverEnv().APP_SECRET;
  if (!secret) throw new Error("APP_SECRET is required for payment links.");
  return createHmac("sha256", secret).update(`pay-link:${tenantId}:${version}`).digest();
}

export function payToken(tenantId: number, version: number): string {
  return `${tenantId}-${sign(tenantId, version).toString("base64url")}`;
}

export function parsePayToken(token: string): { tenantId: number; signature: string } | null {
  const m = /^(\d{1,15})-([A-Za-z0-9_-]{43})$/.exec(token);
  return m ? { tenantId: Number(m[1]), signature: m[2] } : null;
}

export function payTokenMatches(signature: string, tenantId: number, version: number): boolean {
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(tenantId, version).toString("base64url"));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
