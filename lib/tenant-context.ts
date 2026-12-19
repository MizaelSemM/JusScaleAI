import { AsyncLocalStorage } from "node:async_hooks";
import type { Role } from "./generated/prisma/enums";

export type TenantContext = {
  organizationId: string;
  userId: string;
  role: Role;
};

export class MissingTenantContextError extends Error {
  constructor() {
    super(
      "Contexto de tenant ausente. Use withSession(), withAdmin() ou runWithTenant() para abrir o contexto.",
    );
    this.name = "MissingTenantContextError";
  }
}

const tenantStorage = new AsyncLocalStorage<TenantContext>();

export function runWithTenant<T>(context: TenantContext, callback: () => T): T {
  return tenantStorage.run(context, callback);
}

export function getTenantContext(): TenantContext | undefined {
  return tenantStorage.getStore();
}

export function requireTenantContext(): TenantContext {
  const context = tenantStorage.getStore();

  if (!context) {
    throw new MissingTenantContextError();
  }

  return context;
}
