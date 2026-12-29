import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { tenantMembers, tenants, type TenantRole } from "@/db/schema";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";

export const TENANT_COOKIE = "polly_tenant";

export type TenantContext = {
  user: CurrentUser;
  tenant: { id: number; name: string; slug: string; status: string };
  role: TenantRole;
};

export type Membership = { tenantId: number; name: string; slug: string; status: string; role: TenantRole };

/**
 * Requires a signed-in user; otherwise redirects to the sign-in page.
 * Platform admins must set up two-step sign-in before doing anything else.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.isPlatformAdmin && !user.totpEnabled) redirect("/two-step/setup");
  return user;
}

/** Requires the platform owner (you). */
export async function requirePlatformAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isPlatformAdmin) redirect("/admin");
  return user;
}

/** All organizations the user belongs to. */
export const getMemberships = cache(async (userId: number): Promise<Membership[]> => {
  return getDb()
    .select({
      tenantId: tenants.id,
      name: tenants.name,
      slug: tenants.slug,
      status: tenants.status,
      role: tenantMembers.role,
    })
    .from(tenantMembers)
    .innerJoin(tenants, eq(tenants.id, tenantMembers.tenantId))
    .where(eq(tenantMembers.userId, userId))
    .orderBy(asc(tenants.name));
});

/**
 * Resolves the organization being worked on (from the polly_tenant cookie, or the
 * user's only/first membership). Returns null when the user has no organization.
 */
export const getTenantContext = cache(async (): Promise<TenantContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.isPlatformAdmin && !user.totpEnabled) return null; // must finish two-step setup first
  const memberships = await getMemberships(user.id);
  if (memberships.length === 0) return null;
  // The add-in sends its chosen organization in a header; browsers use a cookie.
  const chosen = Number((await headers()).get("x-polly-tenant") ?? (await cookies()).get(TENANT_COOKIE)?.value);
  const m = memberships.find((x) => x.tenantId === chosen) ?? memberships[0];
  return {
    user,
    tenant: { id: m.tenantId, name: m.name, slug: m.slug, status: m.status },
    role: m.role,
  };
});

/**
 * Requires a signed-in member of an active organization, optionally with a given role.
 * Use in every page and server action under /admin.
 */
export async function requireTenant(roles?: TenantRole[]): Promise<TenantContext> {
  await requireUser();
  const ctx = await getTenantContext();
  if (!ctx) redirect("/admin/no-organization");
  if (ctx.tenant.status === "suspended" || ctx.tenant.status === "closed") redirect("/admin/suspended");
  if (roles && !roles.includes(ctx.role)) redirect("/admin");
  return ctx;
}

/**
 * For the billing page: an organization admin, even while billing has suspended the
 * organization, so they can pay. The page itself checks who did the suspending.
 */
export async function requireBillingAdmin(): Promise<TenantContext> {
  await requireUser();
  const ctx = await getTenantContext();
  if (!ctx) redirect("/admin/no-organization");
  if (ctx.tenant.status === "closed") redirect("/admin/suspended");
  if (ctx.role !== "admin") redirect(ctx.tenant.status === "suspended" ? "/admin/suspended" : "/admin");
  return ctx;
}

/** True if the user is a member of the tenant (used when switching organizations). */
export async function isMember(userId: number, tenantId: number): Promise<boolean> {
  const rows = await getDb()
    .select({ userId: tenantMembers.userId })
    .from(tenantMembers)
    .where(and(eq(tenantMembers.userId, userId), eq(tenantMembers.tenantId, tenantId)))
    .limit(1);
  return rows.length > 0;
}
