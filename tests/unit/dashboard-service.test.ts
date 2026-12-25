import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tenantDb: vi.fn(),
}));

vi.mock("@/lib/tenant-prisma", () => ({
  tenantDb: mocks.tenantDb,
}));

import {
  ACTIVE_MATTER_STATUSES,
  DASHBOARD_RECENT_LIMIT,
  getDashboardSummary,
} from "@/server/services/dashboard";

const db = {
  client: {
    count: vi.fn(),
    findMany: vi.fn(),
  },
  matter: {
    count: vi.fn(),
    findMany: vi.fn(),
  },
  form: {
    count: vi.fn(),
  },
};

const activeClient = {
  id: "client-1",
  name: "Maria Silva",
  personType: "FISICA",
  createdAt: new Date("2026-12-20T10:00:00.000Z"),
};

const recentMatter = {
  id: "matter-1",
  clientId: "client-1",
  title: "Revisão de contrato",
  status: "EM_ANDAMENTO",
  openedAt: new Date("2026-12-20T11:00:00.000Z"),
};

describe("server/services/dashboard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.tenantDb.mockReturnValue(db);
    db.client.count.mockResolvedValueOnce(3).mockResolvedValueOnce(4);
    db.matter.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
    db.form.count.mockResolvedValue(1);
    db.client.findMany
      .mockResolvedValueOnce([activeClient])
      .mockResolvedValueOnce([{ id: "client-1", name: "Maria Silva" }]);
    db.matter.findMany.mockResolvedValue([recentMatter]);
  });

  it("retorna totais e recentes não arquivados, sem contar CONCLUIDO como ativo", async () => {
    const result = await getDashboardSummary();

    expect(ACTIVE_MATTER_STATUSES).toEqual([
      "ABERTO",
      "EM_ANDAMENTO",
      "AGUARDANDO_CLIENTE",
    ]);
    expect(result).toEqual({
      hasAnyData: true,
      totals: {
        activeClients: 3,
        activeMatters: 2,
      },
      recentClients: [activeClient],
      recentMatters: [
        {
          id: "matter-1",
          title: "Revisão de contrato",
          status: "EM_ANDAMENTO",
          openedAt: recentMatter.openedAt,
          client: { id: "client-1", name: "Maria Silva" },
        },
      ],
    });

    expect(db.client.count).toHaveBeenNthCalledWith(1, {
      where: { archivedAt: null },
    });
    expect(db.client.count).toHaveBeenNthCalledWith(2);
    expect(db.matter.count).toHaveBeenNthCalledWith(1, {
      where: {
        archivedAt: null,
        status: { in: [...ACTIVE_MATTER_STATUSES] },
      },
    });
    expect(db.matter.count).toHaveBeenNthCalledWith(2);
    expect(db.form.count).toHaveBeenCalledWith();

    expect(db.client.findMany).toHaveBeenNthCalledWith(1, {
      where: { archivedAt: null },
      select: {
        id: true,
        name: true,
        personType: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: DASHBOARD_RECENT_LIMIT,
    });
    expect(db.matter.findMany).toHaveBeenCalledWith({
      where: { archivedAt: null, status: { not: "ARQUIVADO" } },
      select: {
        id: true,
        clientId: true,
        title: true,
        status: true,
        openedAt: true,
      },
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
      take: DASHBOARD_RECENT_LIMIT,
    });
    expect(db.client.findMany).toHaveBeenNthCalledWith(2, {
      where: { id: { in: ["client-1"] } },
      select: { id: true, name: true },
    });
  });

  it("mantém hasAnyData com registros arquivados, mas zera totais e recentes", async () => {
    db.client.count
      .mockReset()
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);
    db.matter.count
      .mockReset()
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);
    db.form.count.mockReset().mockResolvedValue(1);
    db.client.findMany.mockReset().mockResolvedValue([]);
    db.matter.findMany.mockReset().mockResolvedValue([]);

    const result = await getDashboardSummary();

    expect(result).toEqual({
      hasAnyData: true,
      totals: {
        activeClients: 0,
        activeMatters: 0,
      },
      recentClients: [],
      recentMatters: [],
    });
    expect(db.client.findMany).toHaveBeenCalledTimes(1);
  });

  it("retorna hasAnyData falso quando não há nenhum registro", async () => {
    db.client.count.mockReset().mockResolvedValue(0);
    db.matter.count.mockReset().mockResolvedValue(0);
    db.form.count.mockReset().mockResolvedValue(0);
    db.client.findMany.mockReset().mockResolvedValue([]);
    db.matter.findMany.mockReset().mockResolvedValue([]);

    const result = await getDashboardSummary();

    expect(result).toEqual({
      hasAnyData: false,
      totals: {
        activeClients: 0,
        activeMatters: 0,
      },
      recentClients: [],
      recentMatters: [],
    });
    expect(db.client.findMany).toHaveBeenCalledTimes(1);
  });

  it("deduplica clientes dos recentes e ignora atendimento sem cliente resolvido", async () => {
    const secondClient = {
      id: "client-2",
      name: "João Souza",
      personType: "FISICA",
      createdAt: new Date("2026-12-19T10:00:00.000Z"),
    };

    db.client.findMany
      .mockReset()
      .mockResolvedValueOnce([activeClient, secondClient])
      .mockResolvedValueOnce([{ id: "client-1", name: "Maria Silva" }]);
    db.matter.findMany.mockReset().mockResolvedValue([
      recentMatter,
      { ...recentMatter, id: "matter-2" },
      {
        ...recentMatter,
        id: "matter-3",
        clientId: "client-2",
        title: "Atendimento sem cliente",
      },
    ]);

    const result = await getDashboardSummary();

    expect(db.client.findMany).toHaveBeenNthCalledWith(2, {
      where: { id: { in: ["client-1", "client-2"] } },
      select: { id: true, name: true },
    });
    expect(result.recentMatters.map((matter) => matter.id)).toEqual([
      "matter-1",
      "matter-2",
    ]);
  });
});
