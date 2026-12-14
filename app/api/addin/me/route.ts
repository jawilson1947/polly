import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getMemberships, getTenantContext } from "@/lib/auth/guards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/addin/me: who's signed in to the add-in and which organizations they can use. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required.", code: "unauthorized" }, { status: 401 });
  if (user.isPlatformAdmin && !user.totpEnabled) {
    return NextResponse.json({ error: "Finish setting up two-step sign-in first.", code: "two_step_setup" }, { status: 403 });
  }
  const memberships = await getMemberships(user.id);
  const ctx = await getTenantContext();
  return NextResponse.json(
    {
      user: { name: user.name, email: user.email },
      tenants: memberships.filter((m) => m.status === "active" || m.status === "past_due").map((m) => ({ id: m.tenantId, name: m.name })),
      currentTenantId: ctx?.tenant.id ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
