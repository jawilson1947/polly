import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth/session";

export const runtime = "nodejs";

/** POST /api/addin/signout: ends the add-in's sign-in token. */
export async function POST() {
  await destroySession();
  return NextResponse.json({ ok: true });
}
