import { randomBytes } from "node:crypto";
import { sha256 } from "./crypto";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/** Ten one-time recovery codes like "k7m2-9qpx-4hts". Returns the codes and their hashes. */
export function generateRecoveryCodes(n = 10): { codes: string[]; hashes: string[] } {
  const codes: string[] = [];
  for (let i = 0; i < n; i++) {
    const bytes = randomBytes(12);
    let s = "";
    for (let j = 0; j < 12; j++) s += ALPHABET[bytes[j] % ALPHABET.length];
    codes.push(`${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`);
  }
  return { codes, hashes: codes.map((c) => sha256(normalizeRecoveryCode(c))) };
}

export function normalizeRecoveryCode(code: string): string {
  return code.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** If `code` matches an unused recovery code, returns the remaining hashes; otherwise null. */
export function useRecoveryCode(hashes: string[] | null, code: string): string[] | null {
  if (!hashes?.length) return null;
  const h = sha256(normalizeRecoveryCode(code));
  const i = hashes.indexOf(h);
  return i < 0 ? null : [...hashes.slice(0, i), ...hashes.slice(i + 1)];
}
