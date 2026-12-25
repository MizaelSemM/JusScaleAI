import type { MatterStatus, PersonType } from "@/lib/generated/prisma/client";
import { tenantDb } from "@/lib/tenant-prisma";

export const DASHBOARD_RECENT_LIMIT = 5;

export const ACTIVE_MATTER_STATUSES = [
  "ABERTO",
  "EM_ANDAMENTO",
  "AGUARDANDO_CLIENTE",
] as const satisfies readonly MatterStatus[];

export type DashboardClientSummary = {
  id: string;
  name: string;
  personType: PersonType;
  createdAt: Date;
};

export type DashboardMatterSummary = {
  id: string;
  title: string;
  status: MatterStatus;
  openedAt: Date;
  client: {
    id: string;
    name: string;
  };
};

export type DashboardSummary = {
  hasAnyData: boolean;
  totals: {
    activeClients: number;
    activeMatters: number;
  };
  recentClients: DashboardClientSummary[];
  recentMatters: DashboardMatterSummary[];
};

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const db = tenantDb();

  const [
    activeClients,
    activeMatters,
    totalClients,
    totalMatters,
    totalForms,
    recentClients,
    recentMatters,
  ] = await Promise.all([
    db.client.count({ where: { archivedAt: null } }),
    db.matter.count({
      where: {
        archivedAt: null,
        status: { in: [...ACTIVE_MATTER_STATUSES] },
      },
    }),
    db.client.count(),
    db.matter.count(),
    db.form.count(),
    db.client.findMany({
      where: { archivedAt: null },
      select: {
        id: true,
        name: true,
        personType: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: DASHBOARD_RECENT_LIMIT,
    }),
    db.matter.findMany({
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
    }),
  ]);

  const clientIds = [
    ...new Set(recentMatters.map((matter) => matter.clientId)),
  ];
  const matterClients =
    clientIds.length === 0
      ? []
      : await db.client.findMany({
          where: { id: { in: clientIds } },
          select: { id: true, name: true },
        });
  const clientsById = new Map(
    matterClients.map((client) => [client.id, client]),
  );

  return {
    hasAnyData: totalClients > 0 || totalMatters > 0 || totalForms > 0,
    totals: {
      activeClients,
      activeMatters,
    },
    recentClients,
    recentMatters: recentMatters.flatMap((matter) => {
      const client = clientsById.get(matter.clientId);

      if (!client) {
        return [];
      }

      return [
        {
          id: matter.id,
          title: matter.title,
          status: matter.status,
          openedAt: matter.openedAt,
          client,
        },
      ];
    }),
  };
}
