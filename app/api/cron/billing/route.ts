import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sha256 } from "@/lib/auth/crypto";
import { runDailyBilling } from "@/lib/billing";
import { serverEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Daily billing job (see vercel.json): reminders, grace period and suspension. Does nothing while billing is off. */
export async function GET(req: Request) {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set." }, { status: 503 });
  const given = Buffer.from(sha256(req.headers.get("authorization") ?? ""));
  if (!timingSafeEqual(given, Buffer.from(sha256(`Bearer ${secret}`)))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await runDailyBilling());
}
