import type { AuditLog, Prisma } from "@/lib/generated/prisma/client";
import { listAuditLogsSchema, recordAuditSchema } from "@/lib/schemas/audit";
import {
  requireAuthenticatedTenantContext,
  requirePublicTenantContext,
} from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import { AuditError, ForbiddenError } from "@/server/errors";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

type AuditWriter = {
  auditLog: {
    create(args: never): PromiseLike<unknown>;
  };
};

export type AuditLogListResult = {
  items: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function assertCanViewAudit(): void {
  const { role } = requireAuthenticatedTenantContext();

  if (!ADMIN_ROLES.has(role)) {
    throw new ForbiddenError(
      "Apenas OWNER ou ADMIN podem visualizar a auditoria.",
    );
  }
}

export async function recordAudit(
  input: unknown,
  client?: AuditWriter,
): Promise<AuditLog> {
  const parsed = recordAuditSchema.safeParse(input);

  if (!parsed.success) {
    throw new AuditError();
  }

  // Eventos públicos usam ator nulo e passam por recordPublicAudit.
  if (parsed.data.action === "submission.received") {
    throw new AuditError();
  }

  const context = requireAuthenticatedTenantContext();
  const data = parsed.data;
  const db = client ?? tenantDb();

  try {
    const created = await db.auditLog.create({
      data: {
        actorUserId: context.userId,
        entityType: data.entityType,
        entityId: data.entityId,
        action: data.action,
        changedFields: data.changedFields,
        metadata: data.metadata ?? undefined,
        requestId: data.requestId ?? null,
      },
    } as unknown as Prisma.AuditLogCreateArgs as never);

    return created as AuditLog;
  } catch {
    throw new AuditError();
  }
}

const PUBLIC_AUDIT_ACTIONS = new Set(["submission.received"]);

/**
 * Registra evento de auditoria de fluxo público com ator nulo (sem usuário).
 * Hoje só `submission.received` é permitido; nunca grava respostas, nomes de
 * arquivo ou PII. Deve rodar dentro de `runWithPublicTenant()`.
 */
export async function recordPublicAudit(
  input: unknown,
  client?: AuditWriter,
): Promise<AuditLog> {
  const parsed = recordAuditSchema.safeParse(input);

  if (!parsed.success) {
    throw new AuditError();
  }

  const data = parsed.data;

  if (
    data.entityType !== "submission" ||
    !PUBLIC_AUDIT_ACTIONS.has(data.action)
  ) {
    throw new AuditError();
  }

  requirePublicTenantContext();
  const db = client ?? tenantDb();

  try {
    const created = await db.auditLog.create({
      data: {
        actorUserId: null,
        entityType: data.entityType,
        entityId: data.entityId,
        action: data.action,
        changedFields: data.changedFields,
        metadata: undefined,
        requestId: data.requestId ?? null,
      },
    } as unknown as Prisma.AuditLogCreateArgs as never);

    return created as AuditLog;
  } catch {
    throw new AuditError();
  }
}

export async function listAuditLogs(
  input: unknown = {},
): Promise<AuditLogListResult> {
  assertCanViewAudit();
  const { entityType, actorUserId, from, to, page, pageSize } =
    listAuditLogsSchema.parse(input);

  const where: Prisma.AuditLogWhereInput = {};

  if (entityType !== "all") {
    where.entityType = entityType;
  }

  if (actorUserId) {
    where.actorUserId = actorUserId;
  }

  if (from || to) {
    where.createdAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }

  const db = tenantDb();
  const [items, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.auditLog.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function listAuditActors(): Promise<string[]> {
  assertCanViewAudit();

  const rows = await tenantDb().auditLog.findMany({
    distinct: ["actorUserId"],
    select: { actorUserId: true },
    orderBy: { actorUserId: "asc" },
  });

  return rows
    .map((row) => row.actorUserId)
    .filter((actorUserId): actorUserId is string => actorUserId !== null);
}
