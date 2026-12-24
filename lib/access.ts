import { ForbiddenError } from "@/server/errors";
import type { ActiveOrganizationMembership, AuthContext } from "./session";
import { requireAuth, resolveActiveOrganization } from "./session";
import { runWithTenant } from "./tenant-context";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

export type WithOrganizationOptions = {
  organizationId?: string | null;
};

function withActiveOrganization(
  context: AuthContext,
  membership: ActiveOrganizationMembership,
): AuthContext {
  return {
    ...context,
    organization: membership.organization,
    role: membership.role,
  };
}

function toTenantContext(
  membership: ActiveOrganizationMembership,
  userId: string,
) {
  return {
    organizationId: membership.organization.id,
    userId,
    role: membership.role,
  };
}

export async function withSession<T>(
  handler: (context: AuthContext) => T | Promise<T>,
  options?: WithOrganizationOptions,
): Promise<T> {
  const context = await requireAuth();
  const membership = await resolveActiveOrganization(
    context,
    options?.organizationId,
  );

  return runWithActiveOrganization(context, membership, handler);
}

export async function withAdmin<T>(
  handler: (context: AuthContext) => T | Promise<T>,
  options?: WithOrganizationOptions,
): Promise<T> {
  const context = await requireAuth();
  const membership = await resolveActiveOrganization(
    context,
    options?.organizationId,
  );

  if (!ADMIN_ROLES.has(membership.role)) {
    throw new ForbiddenError("Papel não autorizado para esta organização.");
  }

  return runWithActiveOrganization(context, membership, handler);
}

export async function runWithActiveOrganization<T>(
  context: AuthContext,
  membership: ActiveOrganizationMembership,
  handler: (context: AuthContext) => T | Promise<T>,
): Promise<T> {
  const activeContext = withActiveOrganization(context, membership);
  const result = await runWithTenant(
    toTenantContext(membership, activeContext.user.id),
    () => handler(activeContext),
  );

  return result;
}
