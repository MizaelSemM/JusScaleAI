import { AsyncLocalStorage } from "node:async_hooks";
import type { Role } from "./generated/prisma/enums";

export type TenantContext = {
  organizationId: string;
  userId: string;
  role: Role;
};

export type PublicTenantContext = {
  organizationId: string;
  userId: null;
  role: null;
  /** Contexto público não tem usuário/sessão; derivado de um link de coleta. */
  public: true;
};

/** União usada apenas pela extensão tenant, que depende somente de organizationId. */
export type AnyTenantContext = TenantContext | PublicTenantContext;

export class MissingTenantContextError extends Error {
  constructor() {
    super(
      "Contexto de tenant ausente. Use withSession(), withAdmin() ou runWithTenant() para abrir o contexto.",
    );
    this.name = "MissingTenantContextError";
  }
}

const tenantStorage = new AsyncLocalStorage<AnyTenantContext>();

export function runWithTenant<T>(context: TenantContext, callback: () => T): T {
  return tenantStorage.run(context, callback);
}

/**
 * Abre um contexto de tenant sem usuário, exclusivo para a resolução pública
 * de links de coleta. Não concede papel nem identidade de usuário: qualquer
 * tentativa de gravar auditoria ou usar RBAC autenticado falha explicitamente.
 */
export function runWithPublicTenant<T>(
  organizationId: string,
  callback: () => T,
): T {
  const context: PublicTenantContext = {
    organizationId,
    userId: null,
    role: null,
    public: true,
  };

  return tenantStorage.run(context, callback);
}

export function getTenantContext(): AnyTenantContext | undefined {
  return tenantStorage.getStore();
}

export function requireTenantContext(): AnyTenantContext {
  const context = tenantStorage.getStore();

  if (!context) {
    throw new MissingTenantContextError();
  }

  return context;
}

/**
 * Exige um contexto autenticado com usuário. Usado por recordAudit e por
 * verificações de papel; o contexto público nunca satisfaz esta chamada.
 */
export function requireAuthenticatedTenantContext(): TenantContext {
  const context = requireTenantContext();

  if ("public" in context && context.public) {
    throw new Error("Esta operação exige um contexto autenticado com usuário.");
  }

  return context as TenantContext;
}

/**
 * Exige um contexto público derivado de link de coleta (sem usuário/papel).
 * Usado apenas por eventos públicos explicitamente permitidos na auditoria.
 */
export function requirePublicTenantContext(): PublicTenantContext {
  const context = requireTenantContext();

  if (!("public" in context && context.public)) {
    throw new Error("Esta operação exige um contexto público de coleta.");
  }

  return context as PublicTenantContext;
}
