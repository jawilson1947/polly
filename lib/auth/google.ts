import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { appBaseUrl } from "@/lib/urls";

/**
 * "Sign in with Google" using the OAuth 2.0 authorization-code flow with PKCE.
 * No extra packages: the ID token comes straight from Google's token endpoint over
 * TLS, so (per OpenID Connect Core §3.1.3.7) its claims are checked rather than its
 * signature. Google only proves who the person is; they still need a Polly account.
 */

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const STATE_COOKIE = "polly_google";
const STATE_MINUTES = 10;

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function credentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set.");
  return { clientId, clientSecret };
}

export async function googleRedirectUri(): Promise<string> {
  return `${await appBaseUrl()}/api/auth/google/callback`;
}

function sign(payload: string): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) throw new Error("APP_SECRET is missing or shorter than 32 characters.");
  return createHmac("sha256", secret).update(`google:${payload}`).digest("base64url");
}

type PendingGoogle = { state: string; nonce: string; verifier: string; next: string | null; exp: number };

/** Builds the Google consent URL and remembers state/nonce/PKCE verifier in a signed, short-lived cookie. */
export async function beginGoogleSignIn(next: string | null): Promise<string> {
  const { clientId } = credentials();
  const pending: PendingGoogle = {
    state: randomBytes(16).toString("base64url"),
    nonce: randomBytes(16).toString("base64url"),
    verifier: randomBytes(32).toString("base64url"),
    next,
    exp: Date.now() + STATE_MINUTES * 60_000,
  };
  const payload = Buffer.from(JSON.stringify(pending)).toString("base64url");
  (await cookies()).set(STATE_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // sent on Google's top-level redirect back to us
    path: "/api/auth/google",
    maxAge: STATE_MINUTES * 60,
  });
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: await googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: createHash("sha256").update(pending.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${AUTH_URL}?${params}`;
}

async function takePending(): Promise<PendingGoogle | null> {
  const store = await cookies();
  const raw = store.get(STATE_COOKIE)?.value;
  store.delete({ name: STATE_COOKIE, path: "/api/auth/google" });
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as PendingGoogle;
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

export type GoogleIdentity = { sub: string; email: string; name: string | null; next: string | null };
export type GoogleResult = { ok: true; identity: GoogleIdentity } | { ok: false; reason: "cancelled" | "expired" | "failed" | "unverified" };

/** Handles Google's redirect: checks state, swaps the code for an ID token and validates its claims. */
export async function completeGoogleSignIn(params: URLSearchParams): Promise<GoogleResult> {
  const pending = await takePending();
  if (params.get("error")) return { ok: false, reason: "cancelled" };
  const code = params.get("code");
  const state = params.get("state");
  if (!pending) return { ok: false, reason: "expired" };
  if (!code || !state || state.length !== pending.state.length || !timingSafeEqual(Buffer.from(state), Buffer.from(pending.state))) {
    return { ok: false, reason: "failed" };
  }

  const { clientId, clientSecret } = credentials();
  let idToken: string | undefined;
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: await googleRedirectUri(),
        grant_type: "authorization_code",
        code_verifier: pending.verifier,
      }),
      cache: "no-store",
    });
    const body = (await res.json()) as { id_token?: string; error?: string; error_description?: string };
    if (!res.ok) {
      console.error("google sign-in: token exchange failed", res.status, body.error, body.error_description);
      return { ok: false, reason: "failed" };
    }
    idToken = body.id_token;
  } catch (err) {
    console.error("google sign-in: token exchange error", err);
    return { ok: false, reason: "failed" };
  }
  if (!idToken) return { ok: false, reason: "failed" };

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"));
  } catch {
    return { ok: false, reason: "failed" };
  }
  const now = Math.floor(Date.now() / 1000);
  const issOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  const audOk = claims.aud === clientId || (Array.isArray(claims.aud) && claims.aud.includes(clientId));
  if (!issOk || !audOk || typeof claims.exp !== "number" || claims.exp < now || claims.nonce !== pending.nonce || typeof claims.sub !== "string") {
    console.error("google sign-in: ID token failed validation");
    return { ok: false, reason: "failed" };
  }
  if (typeof claims.email !== "string" || claims.email_verified !== true) return { ok: false, reason: "unverified" };

  return {
    ok: true,
    identity: {
      sub: claims.sub,
      email: claims.email,
      name: typeof claims.name === "string" ? claims.name : null,
      next: pending.next,
    },
  };
}
