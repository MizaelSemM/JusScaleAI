import { requireAuth, requireRole, type AuthContext } from "./session";
import { runWithTenant } from "./tenant-context";

function toTenantContext(context: AuthContext) {
  return {
    organizationId: context.organization.id,
    userId: context.user.id,
    role: context.role,
  };
}

export async function withSession<T>(
  handler: (context: AuthContext) => T | Promise<T>,
): Promise<T> {
  const context = await requireAuth();

  return runWithTenant(toTenantContext(context), () => handler(context));
}

export async function withAdmin<T>(
  handler: (context: AuthContext) => T | Promise<T>,
): Promise<T> {
  const context = await requireRole("OWNER", "ADMIN");

  return runWithTenant(toTenantContext(context), () => handler(context));
}
