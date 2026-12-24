import { Prisma } from "./generated/prisma/client";
import { prismaBase } from "./prisma";
import { requireTenantContext } from "./tenant-context";
import {
  assertSafeTenantOperation,
  readRuntimeDataModel,
} from "./tenant-relations";

export {
  NestedTenantWriteError,
  OrganizationReassignmentError,
  TenantRelationMetadataError,
  UnsupportedTenantRelationFilterError,
} from "./tenant-relations";

const ORGANIZATION_FIELD = "organizationId";

const SYSTEM_MODELS = new Set([
  "User",
  "Organization",
  "Session",
  "Account",
  "Verification",
  "RateLimitCounter",
]);

export class UnsupportedTenantModelError extends Error {
  constructor(model: string) {
    super(
      `O model ${model} é gerenciado pelo sistema e não pode ser acessado via tenantDb(). Use prismaBase em código de sistema.`,
    );
    this.name = "UnsupportedTenantModelError";
  }
}

const FILTER_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
]);

const UPDATE_OPERATIONS = new Set([
  "update",
  "updateMany",
  "updateManyAndReturn",
]);

const CREATE_OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
]);

type TenantQueryArgs = {
  where?: Record<string, unknown>;
  data?: unknown;
  create?: unknown;
  update?: unknown;
};

function withTenantWhere(
  where: Record<string, unknown> | undefined,
  organizationId: string,
): Record<string, unknown> {
  const filters = where ?? {};
  const existingAnd = filters.AND;
  const andFilters = Array.isArray(existingAnd)
    ? existingAnd
    : existingAnd !== undefined
      ? [existingAnd]
      : [];

  return {
    ...filters,
    AND: [...andFilters, { [ORGANIZATION_FIELD]: organizationId }],
  };
}

function withTenantData(data: unknown, organizationId: string): unknown {
  if (Array.isArray(data)) {
    return data.map((item) => ({
      ...((item ?? {}) as Record<string, unknown>),
      [ORGANIZATION_FIELD]: organizationId,
    }));
  }

  return {
    ...((data ?? {}) as Record<string, unknown>),
    [ORGANIZATION_FIELD]: organizationId,
  };
}

const tenantExtension = Prisma.defineExtension({
  name: "tenant-scoped",
  query: {
    $allModels: {
      async $allOperations({ args, model, operation, query }) {
        const { organizationId } = requireTenantContext();

        if (SYSTEM_MODELS.has(model)) {
          throw new UnsupportedTenantModelError(model);
        }

        const currentArgs = (args ?? {}) as TenantQueryArgs;

        assertSafeTenantOperation({
          runtimeDataModel: readRuntimeDataModel(prismaBase),
          model,
          operation,
          data: currentArgs.data,
          create: currentArgs.create,
          update: currentArgs.update,
          where: currentArgs.where,
        });

        if (FILTER_OPERATIONS.has(operation)) {
          const nextArgs: TenantQueryArgs = {
            ...currentArgs,
            where: withTenantWhere(currentArgs.where, organizationId),
          };

          if (UPDATE_OPERATIONS.has(operation)) {
            nextArgs.data = withTenantData(currentArgs.data, organizationId);
          }

          return query(nextArgs as never);
        }

        if (CREATE_OPERATIONS.has(operation)) {
          return query({
            ...currentArgs,
            data: withTenantData(currentArgs.data, organizationId),
          } as never);
        }

        if (operation === "upsert") {
          return query({
            ...currentArgs,
            where: withTenantWhere(currentArgs.where, organizationId),
            create: withTenantData(currentArgs.create, organizationId),
            update: withTenantData(currentArgs.update, organizationId),
          } as never);
        }

        throw new Error(
          `Operação Prisma não suportada pelo tenantDb(): ${operation}.`,
        );
      },
    },
  },
});

function createTenantClient() {
  return prismaBase.$extends(tenantExtension);
}

let cachedTenantClient: ReturnType<typeof createTenantClient> | undefined;

export type TenantDb = ReturnType<typeof createTenantClient>;

export function tenantDb(): TenantDb {
  requireTenantContext();
  cachedTenantClient ??= createTenantClient();
  return cachedTenantClient;
}
