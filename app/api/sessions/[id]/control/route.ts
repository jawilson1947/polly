import { NextResponse, type NextRequest } from "next/server";
import { apiTenant } from "@/lib/api-auth";
import { runControl, type ControlCommand } from "@/lib/session-control";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/sessions/{id}/control  { op: "open" | "addTime" | "close" | "end", ... } (add-in and presenter). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { ctx, error } = await apiTenant();
  if (error) return error;
  const { id } = await params;
  const cmd = (await req.json().catch(() => null)) as ControlCommand | null;
  if (!cmd || typeof cmd !== "object") return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const update = await runControl(ctx.tenant.id, Number(id), cmd);
  if (!update) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(update, { headers: { "Cache-Control": "no-store" } });
}
