import "server-only";
import { NextResponse } from "next/server";
import { getTenantContext, type TenantContext } from "@/lib/auth/guards";

/**
 * For API routes: the signed-in member of an active organization (cookie or Bearer token),
 * or a JSON error response to return as-is.
 */
export async function apiTenant(): Promise<{ ctx: TenantContext; error?: never } | { ctx?: never; error: NextResponse }> {
  const ctx = await getTenantContext();
  if (!ctx) return { error: NextResponse.json({ error: "Sign in required.", code: "unauthorized" }, { status: 401 }) };
  if (ctx.tenant.status === "suspended" || ctx.tenant.status === "closed") {
    return { error: NextResponse.json({ error: "This organization is suspended.", code: "suspended" }, { status: 403 }) };
  }
  return { ctx };
}
