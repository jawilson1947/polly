import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes, URL-safe. Used for session cookies and emailed links. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only hashes of tokens are stored, so a database leak can't be used to sign in. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
