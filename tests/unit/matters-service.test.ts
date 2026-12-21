import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ClientArchivedError,
  ClientNotFoundError,
  ForbiddenError,
  InvalidMatterStatusTransitionError,
  MatterArchivedError,
  MatterNotFoundError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  tenantDb: vi.fn(),
  requireAuthenticatedTenantContext: vi.fn(),
}));

vi.mock("@/lib/tenant-prisma", () => ({
  tenantDb: mocks.tenantDb,
}));

vi.mock("@/lib/tenant-context", () => ({
  requireAuthenticatedTenantContext: mocks.requireAuthenticatedTenantContext,
}));

import {
  archiveMatter,
  changeStatus,
  createMatter,
  getMatter,
  listMatters,
  updateMatter,
} from "@/server/services/matters";

const db = {
  $transaction: vi.fn(),
  matter: {
    create: vi.fn(),
    update: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  client: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
};

const now = new Date("2026-12-20T10:00:00.000Z");

const clientSummary = {
  id: "client-1",
  name: "Maria Silva",
  personType: "FISICA",
  document: "52998224725",
};

const matterRecord = {
  id: "matter-1",
  organizationId: "org-1",
  clientId: "client-1",
  title: "Revisão de contrato",
  description: "Analisar cláusulas",
  area: "Trabalhista",
  status: "EM_ANDAMENTO",
  openedAt: now,
  closedAt: null,
  archivedAt: null,
  createdAt: now,
  updatedAt: now,
};

describe("server/services/matters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tenantDb.mockReturnValue(db);
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-1",
      role: "OWNER",
    });
    db.$transaction.mockImplementation(
      async (callback: (client: typeof db) => unknown) => callback(db),
    );
    db.matter.create.mockResolvedValue(matterRecord);
    db.matter.update.mockResolvedValue(matterRecord);
    db.matter.findFirst.mockResolvedValue(matterRecord);
    db.matter.findMany.mockResolvedValue([matterRecord]);
    db.matter.count.mockResolvedValue(1);
    db.client.findFirst.mockResolvedValue(clientSummary);
    db.client.findMany.mockResolvedValue([clientSummary]);
    db.auditLog.create.mockResolvedValue({ id: "audit-1" });
  });

  it("cria atendimento para cliente ativo da organização", async () => {
    db.client.findFirst.mockResolvedValue({
      id: "client-1",
      archivedAt: null,
    });

    const result = await createMatter({
      clientId: "  client-1 ",
      title: "  Revisão de contrato  ",
      description: "  Analisar cláusulas ",
      area: " Trabalhista ",
    });

    expect(result).toBe(matterRecord);
    expect(db.client.findFirst).toHaveBeenCalledWith({
      where: { id: "client-1" },
      select: { id: true, archivedAt: true },
    });
    expect(db.matter.create).toHaveBeenCalledWith({
      data: {
        clientId: "client-1",
        title: "Revisão de contrato",
        description: "Analisar cláusulas",
        area: "Trabalhista",
      },
    });
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: "user-1",
        entityType: "matter",
        entityId: matterRecord.id,
        action: "matter.created",
        changedFields: ["area", "clientId", "description", "title"],
        metadata: undefined,
        requestId: null,
      },
    });
  });

  it("rejeita criação para cliente inexistente, arquivado ou entrada inválida", async () => {
    db.client.findFirst.mockResolvedValueOnce(null);
    await expect(
      createMatter({ clientId: "client-x", title: "Atendimento" }),
    ).rejects.toBeInstanceOf(ClientNotFoundError);

    db.client.findFirst.mockResolvedValueOnce({
      id: "client-1",
      archivedAt: now,
    });
    await expect(
      createMatter({ clientId: "client-1", title: "Atendimento" }),
    ).rejects.toBeInstanceOf(ClientArchivedError);
    expect(db.matter.create).not.toHaveBeenCalled();

    await expect(createMatter({ clientId: "", title: "A" })).rejects.toThrow();
    expect(db.client.findFirst).toHaveBeenCalledTimes(2);
  });

  it("converte violação de FK em ClientNotFoundError", async () => {
    db.client.findFirst.mockResolvedValue({
      id: "client-1",
      archivedAt: null,
    });
    db.matter.create.mockRejectedValue(
      Object.assign(new Error("Foreign key constraint failed"), {
        code: "P2003",
      }),
    );

    await expect(
      createMatter({ clientId: "client-1", title: "Atendimento" }),
    ).rejects.toBeInstanceOf(ClientNotFoundError);
  });

  it("busca atendimento com resumo do cliente e trata ausência", async () => {
    await expect(getMatter("matter-1")).resolves.toEqual({
      ...matterRecord,
      client: clientSummary,
    });
    expect(db.matter.findFirst).toHaveBeenCalledWith({
      where: { id: "matter-1" },
    });
    expect(db.client.findFirst).toHaveBeenCalledWith({
      where: { id: "client-1" },
      select: {
        id: true,
        name: true,
        personType: true,
        document: true,
      },
    });

    db.matter.findFirst.mockResolvedValueOnce(null);
    await expect(getMatter("matter-1")).rejects.toBeInstanceOf(
      MatterNotFoundError,
    );

    await expect(getMatter("   ")).rejects.toBeInstanceOf(MatterNotFoundError);
  });

  it("lista atendimentos anexando clientes e aplica filtros/paginação", async () => {
    const defaultResult = await listMatters({});

    expect(db.matter.findMany).toHaveBeenCalledWith({
      where: undefined,
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
      skip: 0,
      take: 10,
    });
    expect(db.matter.count).toHaveBeenCalledWith({ where: undefined });
    expect(defaultResult).toEqual({
      items: [{ ...matterRecord, client: clientSummary }],
      total: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });

    db.matter.count.mockResolvedValue(5);
    const filtered = await listMatters({
      clientId: "client-1",
      status: "EM_ANDAMENTO",
      search: "  contrato ",
      page: "2",
      pageSize: "2",
    });

    expect(db.matter.findMany).toHaveBeenLastCalledWith({
      where: {
        AND: [
          { clientId: "client-1" },
          { status: "EM_ANDAMENTO" },
          {
            OR: [
              { title: { contains: "contrato", mode: "insensitive" } },
              { description: { contains: "contrato", mode: "insensitive" } },
              { area: { contains: "contrato", mode: "insensitive" } },
            ],
          },
        ],
      },
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
      skip: 2,
      take: 2,
    });
    expect(filtered.totalPages).toBe(3);

    db.matter.findMany.mockResolvedValueOnce([]);
    db.matter.count.mockResolvedValueOnce(0);
    await expect(listMatters({ status: "all" })).resolves.toMatchObject({
      items: [],
      total: 0,
      totalPages: 0,
    });
  });

  it("atualiza dados do atendimento ativo e bloqueia arquivado/ausente", async () => {
    await expect(
      updateMatter("matter-1", {
        title: "  Revisão de contrato 2 ",
        description: "",
        area: "",
      }),
    ).resolves.toBe(matterRecord);

    expect(db.matter.update).toHaveBeenCalledWith({
      where: { id: "matter-1" },
      data: {
        title: "Revisão de contrato 2",
        description: null,
        area: null,
      },
    });
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.updated",
        changedFields: ["area", "description", "title"],
        metadata: undefined,
      }),
    });

    db.matter.findFirst.mockResolvedValueOnce({
      ...matterRecord,
      status: "ARQUIVADO",
      archivedAt: now,
    });
    await expect(
      updateMatter("matter-1", { title: "Outro título" }),
    ).rejects.toBeInstanceOf(MatterArchivedError);

    db.matter.findFirst.mockResolvedValueOnce(null);
    await expect(
      updateMatter("matter-1", { title: "Outro título" }),
    ).rejects.toBeInstanceOf(MatterNotFoundError);

    db.matter.update.mockRejectedValueOnce(
      Object.assign(new Error("Record not found"), { code: "P2025" }),
    );
    await expect(
      updateMatter("matter-1", { title: "Outro título" }),
    ).rejects.toBeInstanceOf(MatterNotFoundError);
  });

  it("aplica transições de status válidas e preenche/limpa closedAt", async () => {
    db.matter.findFirst.mockResolvedValue({
      ...matterRecord,
      status: "ABERTO",
    });
    await changeStatus("matter-1", "EM_ANDAMENTO");
    expect(db.matter.update).toHaveBeenLastCalledWith({
      where: { id: "matter-1" },
      data: { status: "EM_ANDAMENTO", closedAt: null },
    });
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.status_changed",
        changedFields: ["status"],
        metadata: { fromStatus: "ABERTO", toStatus: "EM_ANDAMENTO" },
      }),
    });

    db.matter.findFirst.mockResolvedValue({
      ...matterRecord,
      status: "EM_ANDAMENTO",
    });
    await changeStatus("matter-1", "CONCLUIDO");
    expect(db.matter.update).toHaveBeenLastCalledWith({
      where: { id: "matter-1" },
      data: { status: "CONCLUIDO", closedAt: expect.any(Date) },
    });
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        action: "matter.status_changed",
        changedFields: ["closedAt", "status"],
        metadata: { fromStatus: "EM_ANDAMENTO", toStatus: "CONCLUIDO" },
      }),
    });

    db.matter.findFirst.mockResolvedValue({
      ...matterRecord,
      status: "CONCLUIDO",
      closedAt: now,
    });
    await changeStatus("matter-1", "EM_ANDAMENTO");
    expect(db.matter.update).toHaveBeenLastCalledWith({
      where: { id: "matter-1" },
      data: { status: "EM_ANDAMENTO", closedAt: null },
    });
  });

  it("rejeita transição inválida, status ARQUIVADO via changeStatus e atendimento arquivado", async () => {
    db.matter.findFirst.mockResolvedValue({
      ...matterRecord,
      status: "EM_ANDAMENTO",
    });

    await expect(changeStatus("matter-1", "ABERTO")).rejects.toBeInstanceOf(
      InvalidMatterStatusTransitionError,
    );
    await expect(changeStatus("matter-1", "ARQUIVADO")).rejects.toBeInstanceOf(
      InvalidMatterStatusTransitionError,
    );
    expect(db.matter.update).not.toHaveBeenCalled();

    db.matter.findFirst.mockResolvedValueOnce({
      ...matterRecord,
      status: "ARQUIVADO",
      archivedAt: now,
    });
    await expect(
      changeStatus("matter-1", "EM_ANDAMENTO"),
    ).rejects.toBeInstanceOf(MatterArchivedError);

    await expect(changeStatus("matter-1", "INVALIDO")).rejects.toThrow();
  });

  it("só permite que OWNER/ADMIN arquivem, de forma idempotente", async () => {
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-2",
      role: "MEMBER",
    });

    await expect(archiveMatter("matter-1")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.matter.findFirst).not.toHaveBeenCalled();

    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-1",
      role: "ADMIN",
    });
    db.matter.findFirst.mockResolvedValue(null);
    await expect(archiveMatter("matter-1")).rejects.toBeInstanceOf(
      MatterNotFoundError,
    );

    db.matter.findFirst.mockResolvedValue(matterRecord);
    await archiveMatter("matter-1");
    expect(db.matter.update).toHaveBeenCalledWith({
      where: { id: "matter-1" },
      data: { status: "ARQUIVADO", archivedAt: expect.any(Date) },
    });

    const alreadyArchived = {
      ...matterRecord,
      status: "ARQUIVADO",
      archivedAt: now,
    };
    db.matter.update.mockClear();
    db.auditLog.create.mockClear();
    db.matter.findFirst.mockResolvedValue(alreadyArchived);
    await expect(archiveMatter("matter-1")).resolves.toBe(alreadyArchived);
    expect(db.matter.update).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });
});
