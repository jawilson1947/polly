import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { and, asc, count, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { participants, responseChoices, responses } from "@/db/schema";
import { sha256 } from "@/lib/auth/crypto";
import type { MyAnswer, RegistrationMode } from "@/lib/live-types";

export const DEVICE_COOKIE = "polly_device";
const DEVICE_RE = /^[A-Za-z0-9_-]{22}$/;

export type ParticipantRow = typeof participants.$inferSelect;

export function isValidDeviceId(v: unknown): v is string {
  return typeof v === "string" && DEVICE_RE.test(v);
}

/** Device ID from the cookie, or null. */
export async function readDeviceId(): Promise<string | null> {
  const v = (await cookies()).get(DEVICE_COOKIE)?.value;
  return isValidDeviceId(v) ? v : null;
}

/**
 * Returns this browser's device ID: the cookie if present, else the copy the page kept
 * in localStorage, else a new random one. Always (re)sets the cookie.
 */
export async function ensureDeviceId(fromStorage?: unknown): Promise<string> {
  const id = (await readDeviceId()) ?? (isValidDeviceId(fromStorage) ? fromStorage : randomBytes(16).toString("base64url"));
  (await cookies()).set(DEVICE_COOKIE, id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return id;
}

export async function findParticipant(sessionId: number, deviceId: string): Promise<ParticipantRow | null> {
  const [p] = await getDb()
    .select()
    .from(participants)
    .where(and(eq(participants.sessionId, sessionId), eq(participants.deviceIdHash, sha256(deviceId))))
    .limit(1);
  return p ?? null;
}

/** The participant for this browser in the session, from the cookie. */
export async function currentParticipant(sessionId: number): Promise<ParticipantRow | null> {
  const deviceId = await readDeviceId();
  return deviceId ? findParticipant(sessionId, deviceId) : null;
}

export function needsRegistration(mode: RegistrationMode, p: Pick<ParticipantRow, "displayName" | "email"> | null): boolean {
  if (mode === "anonymous") return false;
  if (!p?.displayName) return true;
  return (mode === "name_email" || mode === "verified") && !p.email;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Registration = { name?: string; email?: string };

/** Validates registration fields for the session's mode. Returns an error message or null. */
export function registrationProblem(mode: RegistrationMode, r: Registration): string | null {
  if (mode === "anonymous") return null;
  if (!r.name?.trim()) return "Enter your name.";
  if (r.name.trim().length > 200) return "That name is too long.";
  if (mode === "name_email" || mode === "verified") {
    const email = r.email?.trim() ?? "";
    if (!EMAIL_RE.test(email) || email.length > 254) return "Enter a valid email address.";
  }
  return null;
}

/** Creates or updates the participant row for this device. */
export async function upsertParticipant(opts: {
  sessionId: number;
  deviceId: string;
  mode: RegistrationMode;
  registration?: Registration;
  userAgent?: string | null;
}): Promise<ParticipantRow> {
  const db = getDb();
  const reg = opts.registration;
  const fields =
    opts.mode !== "anonymous" && reg?.name
      ? {
          displayName: reg.name.trim().slice(0, 200),
          email: opts.mode === "name" ? null : (reg.email?.trim().toLowerCase().slice(0, 254) ?? null),
        }
      : {};
  const existing = await findParticipant(opts.sessionId, opts.deviceId);
  if (existing) {
    await db.update(participants).set({ ...fields, lastSeenAt: new Date() }).where(eq(participants.id, existing.id));
    return { ...existing, ...fields };
  }
  try {
    await db.insert(participants).values({
      sessionId: opts.sessionId,
      deviceIdHash: sha256(opts.deviceId),
      userAgentFamily: browserFamily(opts.userAgent),
      lastSeenAt: new Date(),
      ...fields,
    });
  } catch (err) {
    // Two tabs joining at once: the other insert won; fall through and read it.
    if ((err as { cause?: { code?: string } })?.cause?.code !== "ER_DUP_ENTRY") throw err;
  }
  return (await findParticipant(opts.sessionId, opts.deviceId))!;
}

export async function joinedCount(sessionId: number): Promise<number> {
  const [r] = await getDb().select({ n: count() }).from(participants).where(eq(participants.sessionId, sessionId));
  return r?.n ?? 0;
}

export async function myAnswer(participantId: number, sessionQuestionId: number): Promise<MyAnswer> {
  const db = getDb();
  const [r] = await db
    .select({ id: responses.id, yesNo: responses.yesNo, optionId: responses.optionId, valueRaw: responses.valueRaw })
    .from(responses)
    .where(and(eq(responses.participantId, participantId), eq(responses.sessionQuestionId, sessionQuestionId)))
    .limit(1);
  if (!r) return null;
  if (r.yesNo !== null) return { yesNo: r.yesNo };
  if (r.optionId !== null) return { optionId: r.optionId };
  if (r.valueRaw !== null) return { value: r.valueRaw };
  // value_multi: the picks are stored in response_choices.
  const picks = await db
    .select({ optionId: responseChoices.optionId })
    .from(responseChoices)
    .where(eq(responseChoices.responseId, r.id))
    .orderBy(asc(responseChoices.optionId));
  return { optionIds: picks.map((p) => p.optionId) };
}

function browserFamily(ua?: string | null): string | null {
  if (!ua) return null;
  if (/Edg\//.test(ua)) return "Edge";
  if (/CriOS|Chrome\//.test(ua)) return "Chrome";
  if (/FxiOS|Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "Other";
}
