import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health — confirms the app is up and can reach MySQL over TLS. */
export async function GET() {
  const started = Date.now();
  try {
    const pool = getPool();
    const [rows] = await pool.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
    const cipher = (rows as Array<{ Value?: string }>)[0]?.Value ?? "";
    return NextResponse.json({
      status: "ok",
      service: "polly",
      db: { ok: true, tls: cipher.length > 0, latencyMs: Date.now() - started },
    });
  } catch (err) {
    console.error("health: database check failed", err);
    return NextResponse.json(
      { status: "degraded", service: "polly", db: { ok: false } },
      { status: 503 },
    );
  }
}
