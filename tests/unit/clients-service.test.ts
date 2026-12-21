import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ClientDocumentInUseError,
  ClientNotFoundError,
  ForbiddenError,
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
  archiveClient,
  createClient,
  getClient,
  listClientOptions,
  listClients,
  restoreClient,
  updateClient,
} from "@/server/services/clients";

const db = {
  $transaction: vi.fn(),
  client: {
    create: vi.fn(),
    update: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
};

const validCpf = "529.982.247-25";

const clientRecord = {
  id: "client-1",
  organizationId: "org-1",
  personType: "FISICA",
  name: "Maria Silva",
  email: "maria@exemplo.com",
  phone: "11912345678",
  document: "52998224725",
  notes: null,
  archivedAt: null,
  createdAt: new Date("2026-12-20T10:00:00.000Z"),
  updatedAt: new Date("2026-12-20T10:00:00.000Z"),
};

const normalizedData = {
  personType: "FISICA",
  name: "Maria Silva",
  email: "maria@exemplo.com",
  phone: "11912345678",
  document: "52998224725",
  notes: null,
};

describe("server/services/clients", () => {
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
    db.client.create.mockResolvedValue(clientRecord);
    db.client.update.mockResolvedValue(clientRecord);
    db.client.findFirst.mockResolvedValue(clientRecord);
    db.client.findMany.mockResolvedValue([clientRecord]);
    db.client.count.mockResolvedValue(1);
    db.auditLog.create.mockResolvedValue({ id: "audit-1" });
  });

  it("cria cliente com dados validados e normalizados sem organizationId do chamador", async () => {
    const result = await createClient({
      personType: "FISICA",
      name: "  Maria Silva  ",
      email: "  Maria@Exemplo.COM ",
      phone: "+55 (11) 91234-5678",
      document: validCpf,
      notes: "   ",
    });

    expect(result).toBe(clientRecord);
    expect(mocks.tenantDb).toHaveBeenCalledTimes(1);
    expect(db.client.create).toHaveBeenCalledWith({
      data: normalizedData,
    });
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorUserId: "user-1",
        entityType: "client",
        entityId: clientRecord.id,
        action: "client.created",
        changedFields: [
          "document",
          "email",
          "name",
          "notes",
          "personType",
          "phone",
        ],
        metadata: undefined,
        requestId: null,
      },
    });
  });

  it("rejeita entrada inválida antes de chamar o banco", async () => {
    await expect(
      createClient({
        personType: "FISICA",
        name: "A",
      }),
    ).rejects.toThrow();

    expect(db.client.create).not.toHaveBeenCalled();
  });

  it("converte violação de unicidade em ClientDocumentInUseError", async () => {
    db.client.create.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );

    await expect(
      createClient({
        personType: "FISICA",
        name: "Maria Silva",
        document: validCpf,
      }),
    ).rejects.toBeInstanceOf(ClientDocumentInUseError);
  });

  it("propaga erros inesperados no cadastro", async () => {
    db.client.create.mockRejectedValue(new Error("banco indisponível"));

    await expect(
      createClient({ personType: "FISICA", name: "Maria Silva" }),
    ).rejects.toThrow("banco indisponível");
  });

  it("busca cliente por id no tenant e lança erro genérico quando não encontra", async () => {
    await expect(getClient("client-1")).resolves.toBe(clientRecord);
    expect(db.client.findFirst).toHaveBeenCalledWith({
      where: { id: "client-1" },
    });

    db.client.findFirst.mockResolvedValue(null);
    await expect(getClient("client-1")).rejects.toBeInstanceOf(
      ClientNotFoundError,
    );

    await expect(getClient("")).rejects.toBeInstanceOf(ClientNotFoundError);
    expect(db.client.findFirst).toHaveBeenCalledTimes(2);
  });

  it("atualiza cliente normalizando campos e mapeia duplicidade e ausência", async () => {
    await expect(
      updateClient("client-1", {
        personType: "JURIDICA",
        name: "  Empresa Exemplo Ltda ",
        email: "",
        phone: "",
        document: "11.222.333/0001-81",
        notes: "  Observação  ",
      }),
    ).resolves.toBe(clientRecord);

    expect(db.client.update).toHaveBeenCalledWith({
      where: { id: "client-1" },
      data: {
        personType: "JURIDICA",
        name: "Empresa Exemplo Ltda",
        email: null,
        phone: null,
        document: "11222333000181",
        notes: "Observação",
      },
    });
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: {
        actorUserId: "user-1",
        entityType: "client",
        entityId: "client-1",
        action: "client.updated",
        changedFields: [
          "document",
          "email",
          "name",
          "notes",
          "personType",
          "phone",
        ],
        metadata: undefined,
        requestId: null,
      },
    });

    db.client.update.mockRejectedValueOnce(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );
    await expect(
      updateClient("client-1", {
        personType: "FISICA",
        name: "Maria Silva",
        document: validCpf,
      }),
    ).rejects.toBeInstanceOf(ClientDocumentInUseError);

    db.client.update.mockRejectedValueOnce(
      Object.assign(new Error("Record not found"), { code: "P2025" }),
    );
    await expect(
      updateClient("client-1", { personType: "FISICA", name: "Maria Silva" }),
    ).rejects.toBeInstanceOf(ClientNotFoundError);
  });

  it("lista clientes ativos por padrão com paginação e ordenação", async () => {
    const result = await listClients({});

    expect(db.client.findMany).toHaveBeenCalledWith({
      where: { AND: [{ archivedAt: null }] },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: 0,
      take: 10,
    });
    expect(db.client.count).toHaveBeenCalledWith({
      where: { AND: [{ archivedAt: null }] },
    });
    expect(result).toEqual({
      items: [clientRecord],
      total: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });
  });

  it("aplica busca por nome/documento, filtro de arquivados e paginação", async () => {
    db.client.count.mockResolvedValue(5);

    const archivedResult = await listClients({
      search: "  Maria  ",
      status: "archived",
      page: "2",
      pageSize: "2",
    });

    expect(db.client.findMany).toHaveBeenCalledWith({
      where: {
        AND: [
          { archivedAt: { not: null } },
          {
            OR: [{ name: { contains: "Maria", mode: "insensitive" } }],
          },
        ],
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: 2,
      take: 2,
    });
    expect(archivedResult.totalPages).toBe(3);

    await listClients({ search: validCpf });

    expect(db.client.findMany).toHaveBeenLastCalledWith({
      where: {
        AND: [
          { archivedAt: null },
          {
            OR: [
              {
                name: {
                  contains: validCpf,
                  mode: "insensitive",
                },
              },
              { document: { contains: "52998224725" } },
            ],
          },
        ],
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: 0,
      take: 10,
    });
  });

  it("só permite que OWNER/ADMIN arquivem e restaurem clientes", async () => {
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-1",
      role: "MEMBER",
    });

    await expect(archiveClient("client-1")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(restoreClient("client-1")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.client.update).not.toHaveBeenCalled();
  });

  it("arquiva e restaura clientes registrando ou limpando archivedAt", async () => {
    await archiveClient("client-1");

    expect(db.client.update).toHaveBeenCalledWith({
      where: { id: "client-1" },
      data: { archivedAt: expect.any(Date) },
    });
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        entityType: "client",
        entityId: "client-1",
        action: "client.archived",
        changedFields: ["archivedAt"],
        actorUserId: "user-1",
      }),
    });

    await restoreClient("client-1");

    expect(db.client.update).toHaveBeenLastCalledWith({
      where: { id: "client-1" },
      data: { archivedAt: null },
    });
    expect(db.auditLog.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({
        entityType: "client",
        entityId: "client-1",
        action: "client.restored",
        changedFields: ["archivedAt"],
        actorUserId: "user-1",
      }),
    });

    db.client.update.mockRejectedValueOnce(
      Object.assign(new Error("Record not found"), { code: "P2025" }),
    );
    await expect(archiveClient("client-inexistente")).rejects.toBeInstanceOf(
      ClientNotFoundError,
    );
  });

  it("não consulta o banco ao arquivar com id inválido", async () => {
    await expect(archiveClient("   ")).rejects.toBeInstanceOf(
      ClientNotFoundError,
    );
    expect(db.client.update).not.toHaveBeenCalled();
  });

  it("lista opções de clientes para filtros e seleção em atendimentos", async () => {
    const options = [{ id: "client-1", name: "Maria Silva", archivedAt: null }];
    db.client.findMany.mockResolvedValueOnce(options);

    await expect(listClientOptions()).resolves.toEqual(options);
    expect(db.client.findMany).toHaveBeenCalledWith({
      where: undefined,
      select: { id: true, name: true, archivedAt: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });

    db.client.findMany.mockResolvedValueOnce([]);
    await listClientOptions({ activeOnly: true });
    expect(db.client.findMany).toHaveBeenLastCalledWith({
      where: { archivedAt: null },
      select: { id: true, name: true, archivedAt: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  });
});
