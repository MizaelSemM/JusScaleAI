import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuditError, ForbiddenError } from "@/server/errors";

const mocks = vi.hoisted(() => ({
  tenantDb: vi.fn(),
  requireAuthenticatedTenantContext: vi.fn(),
  requirePublicTenantContext: vi.fn(),
}));

vi.mock("@/lib/tenant-prisma", () => ({
  tenantDb: mocks.tenantDb,
}));

vi.mock("@/lib/tenant-context", () => ({
  requireAuthenticatedTenantContext: mocks.requireAuthenticatedTenantContext,
  requirePublicTenantContext: mocks.requirePublicTenantContext,
}));

import * as auditService from "@/server/services/audit";
import {
  listAuditActors,
  listAuditLogs,
  recordAudit,
  recordPublicAudit,
} from "@/server/services/audit";

const auditRecord = {
  id: "audit-1",
  organizationId: "org-1",
  actorUserId: "user-1",
  entityType: "client",
  entityId: "client-1",
  action: "client.created",
  changedFields: ["name"],
  metadata: null,
  requestId: null,
  createdAt: new Date("2026-12-20T12:00:00.000Z"),
};

const db = {
  auditLog: {
    create: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
};

describe("server/services/audit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tenantDb.mockReturnValue(db);
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-1",
      role: "OWNER",
    });
    mocks.requirePublicTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: null,
      role: null,
      public: true,
    });
    db.auditLog.create.mockResolvedValue(auditRecord);
    db.auditLog.findMany.mockResolvedValue([auditRecord]);
    db.auditLog.count.mockResolvedValue(1);
  });

  it("registra ator do contexto e nunca aceita organização do chamador", async () => {
    const result = await recordAudit({
      entityType: "client",
      entityId: "client-1",
      action: "client.created",
      changedFields: ["name", "email"],
    });

    expect(result).toBe(auditRecord);
    expect(mocks.tenantDb).toHaveBeenCalledTimes(1);
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: "user-1",
        entityType: "client",
        entityId: "client-1",
        action: "client.created",
        changedFields: ["name", "email"],
        metadata: undefined,
        requestId: null,
      },
    });
    expect(db.auditLog.create.mock.calls[0]?.[0]).not.toHaveProperty(
      "data.organizationId",
    );
  });

  it("usa o cliente transacional quando informado, sem abrir outro tenantDb", async () => {
    const tx = {
      auditLog: {
        create: vi.fn().mockResolvedValue(auditRecord),
      },
    };

    await recordAudit(
      {
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.status_changed",
        changedFields: ["status"],
        metadata: { fromStatus: "ABERTO", toStatus: "EM_ANDAMENTO" },
        requestId: "req-1",
      },
      tx as never,
    );

    expect(mocks.tenantDb).not.toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: "user-1",
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.status_changed",
        changedFields: ["status"],
        metadata: { fromStatus: "ABERTO", toStatus: "EM_ANDAMENTO" },
        requestId: "req-1",
      },
    });
  });

  it("falha com erro genérico sem vazar PII em validação ou erro do banco", async () => {
    const invalid = recordAudit({
      entityType: "client",
      entityId: "client-1",
      action: "client.updated",
      changedFields: ["Maria Silva"],
    });

    await expect(invalid).rejects.toBeInstanceOf(AuditError);
    await expect(invalid).rejects.toThrow(
      "Não foi possível registrar a auditoria.",
    );
    await expect(invalid).rejects.not.toThrow("Maria");
    expect(db.auditLog.create).not.toHaveBeenCalled();

    db.auditLog.create.mockRejectedValueOnce(
      new Error("duplicate key value: maria@exemplo.com"),
    );

    const failedWrite = recordAudit({
      entityType: "client",
      entityId: "client-1",
      action: "client.created",
      changedFields: ["name"],
    });

    await expect(failedWrite).rejects.toBeInstanceOf(AuditError);
    await expect(failedWrite).rejects.not.toThrow("maria@exemplo.com");
  });

  it("bloqueia submission.received no fluxo autenticado e exige contexto público para eventos públicos", async () => {
    await expect(
      recordAudit({
        entityType: "submission",
        entityId: "response-1",
        action: "submission.received",
        changedFields: [],
      }),
    ).rejects.toBeInstanceOf(AuditError);
    expect(db.auditLog.create).not.toHaveBeenCalled();

    mocks.requirePublicTenantContext.mockImplementationOnce(() => {
      throw new Error("contexto público ausente");
    });
    await expect(
      recordPublicAudit({
        entityType: "submission",
        entityId: "response-1",
        action: "submission.received",
      }),
    ).rejects.toThrow("contexto público ausente");
    expect(db.auditLog.create).not.toHaveBeenCalled();

    await expect(
      recordPublicAudit({
        entityType: "file",
        entityId: "file-1",
        action: "file.downloaded",
      }),
    ).rejects.toBeInstanceOf(AuditError);

    await expect(
      recordPublicAudit({
        entityType: "submission",
        entityId: "response-1",
        action: "submission.received",
        changedFields: ["answers"],
      }),
    ).rejects.toBeInstanceOf(AuditError);
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("registra auditoria pública com ator nulo, sem metadados e sem PII", async () => {
    await recordPublicAudit({
      entityType: "submission",
      entityId: "response-1",
      action: "submission.received",
      changedFields: [],
      requestId: "req-1",
    });

    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: null,
        entityType: "submission",
        entityId: "response-1",
        action: "submission.received",
        changedFields: [],
        metadata: undefined,
        requestId: "req-1",
      },
    });
    expect(mocks.requirePublicTenantContext).toHaveBeenCalled();
    expect(mocks.requireAuthenticatedTenantContext).not.toHaveBeenCalled();
    expect(db.auditLog.create.mock.calls[0]?.[0]).not.toHaveProperty(
      "data.organizationId",
    );

    const tx = {
      auditLog: {
        create: vi.fn().mockResolvedValue(auditRecord),
      },
    };
    await recordPublicAudit(
      {
        entityType: "submission",
        entityId: "response-2",
        action: "submission.received",
      },
      tx as never,
    );
    expect(mocks.tenantDb).toHaveBeenCalledTimes(1);
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: null,
        entityType: "submission",
        entityId: "response-2",
        action: "submission.received",
        changedFields: [],
        metadata: undefined,
        requestId: null,
      },
    });
  });

  it("lista logs apenas para OWNER/ADMIN com filtros e paginação", async () => {
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-2",
      role: "MEMBER",
    });

    await expect(listAuditLogs({})).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listAuditActors()).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.auditLog.findMany).not.toHaveBeenCalled();

    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-3",
      role: "ADMIN",
    });
    db.auditLog.count.mockResolvedValue(5);

    const result = await listAuditLogs({
      entityType: "matter",
      actorUserId: " user-2 ",
      from: "2026-12-01",
      to: "2026-12-20",
      page: "2",
      pageSize: "2",
    });

    const where = {
      entityType: "matter",
      actorUserId: "user-2",
      createdAt: {
        gte: new Date("2026-12-01T00:00:00.000Z"),
        lte: new Date("2026-12-20T23:59:59.999Z"),
      },
    };

    expect(db.auditLog.findMany).toHaveBeenCalledWith({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: 2,
      take: 2,
    });
    expect(db.auditLog.count).toHaveBeenCalledWith({ where });
    expect(result).toEqual({
      items: [auditRecord],
      total: 5,
      page: 2,
      pageSize: 2,
      totalPages: 3,
    });
  });

  it("lista atores distintos apenas para OWNER/ADMIN", async () => {
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-3",
      role: "OWNER",
    });
    db.auditLog.findMany.mockResolvedValueOnce([
      { actorUserId: null },
      { actorUserId: "user-1" },
      { actorUserId: "user-2" },
    ]);

    await expect(listAuditActors()).resolves.toEqual(["user-1", "user-2"]);
    expect(db.auditLog.findMany).toHaveBeenCalledWith({
      distinct: ["actorUserId"],
      select: { actorUserId: true },
      orderBy: { actorUserId: "asc" },
    });
  });

  it("não expõe operações de update/delete/remove no serviço append-only", () => {
    const exportedNames = Object.keys(auditService);

    expect(exportedNames).toEqual(
      expect.arrayContaining([
        "recordAudit",
        "recordPublicAudit",
        "listAuditLogs",
        "listAuditActors",
      ]),
    );
    expect(exportedNames).not.toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^(update|delete|remove|destroy)/i),
      ]),
    );
  });
});
