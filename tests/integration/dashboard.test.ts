import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prismaBase } from "@/lib/prisma";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import { archiveClient, createClient } from "@/server/services/clients";
import { getDashboardSummary } from "@/server/services/dashboard";
import { archiveForm, createForm } from "@/server/services/forms";
import {
  archiveMatter,
  changeStatus,
  createMatter,
} from "@/server/services/matters";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let ownerAId: string;
let ownerBId: string;
let contextOwnerA: TenantContext;
let contextOwnerB: TenantContext;

async function setClientCreatedAt(clientId: string, value: string) {
  await prismaBase.client.update({
    where: { id: clientId },
    data: { createdAt: new Date(value) },
  });
}

async function setMatterOpenedAt(matterId: string, value: string) {
  await prismaBase.matter.update({
    where: { id: matterId },
    data: { openedAt: new Date(value) },
  });
}

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner Painel A", email: email("dashboard-owner-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner Painel B", email: email("dashboard-owner-b") },
    select: { id: true },
  });
  const orgA = await prismaBase.organization.create({
    data: { name: `Painel Org A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Painel Org B ${suffix}` },
    select: { id: true },
  });

  await prismaBase.membership.createMany({
    data: [
      { userId: ownerA.id, organizationId: orgA.id, role: "OWNER" },
      { userId: ownerB.id, organizationId: orgB.id, role: "OWNER" },
    ],
  });

  orgAId = orgA.id;
  orgBId = orgB.id;
  ownerAId = ownerA.id;
  ownerBId = ownerB.id;
  contextOwnerA = { organizationId: orgAId, userId: ownerAId, role: "OWNER" };
  contextOwnerB = { organizationId: orgBId, userId: ownerBId, role: "OWNER" };
});

beforeEach(async () => {
  const organizationIds = [orgAId, orgBId];
  await prismaBase.matter.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await prismaBase.client.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await prismaBase.form.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
});

afterAll(async () => {
  const organizationIds = [orgAId, orgBId];
  await prismaBase.matter.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await prismaBase.client.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await prismaBase.form.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await prismaBase.membership.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await prismaBase.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await prismaBase.user.deleteMany({
    where: { id: { in: [ownerAId, ownerBId] } },
  });
  await prismaBase.$disconnect();
});

describe("Painel (dashboard) com Postgres real", () => {
  it("calcula totais e recentes apenas com registros não arquivados e exclui CONCLUIDO dos ativos", async () => {
    let clientOldId = "";
    let clientNewId = "";
    let archivedClientId = "";
    let matterOpenId = "";
    let matterInProgressId = "";
    let matterDoneId = "";
    let matterArchivedId = "";

    await runWithTenant(contextOwnerA, async () => {
      const clientOld = await createClient({
        personType: "FISICA",
        name: "Cliente Ativo Antigo",
      });
      const clientNew = await createClient({
        personType: "JURIDICA",
        name: "Cliente Ativo Novo",
      });
      const archivedClient = await createClient({
        personType: "FISICA",
        name: "Cliente Arquivado",
      });

      clientOldId = clientOld.id;
      clientNewId = clientNew.id;
      archivedClientId = archivedClient.id;

      await setClientCreatedAt(clientOld.id, "2026-01-01T10:00:00.000Z");
      await setClientCreatedAt(clientNew.id, "2026-01-03T10:00:00.000Z");
      await setClientCreatedAt(archivedClient.id, "2026-01-04T10:00:00.000Z");
      await archiveClient(archivedClient.id);

      const matterOpen = await createMatter({
        clientId: clientOld.id,
        title: "Atendimento aberto",
      });
      const matterInProgress = await createMatter({
        clientId: clientNew.id,
        title: "Atendimento em andamento",
      });
      const matterDone = await createMatter({
        clientId: clientOld.id,
        title: "Atendimento concluído",
      });
      const matterArchived = await createMatter({
        clientId: clientNew.id,
        title: "Atendimento arquivado",
      });

      matterOpenId = matterOpen.id;
      matterInProgressId = matterInProgress.id;
      matterDoneId = matterDone.id;
      matterArchivedId = matterArchived.id;

      await changeStatus(matterInProgress.id, "EM_ANDAMENTO");
      await changeStatus(matterDone.id, "CONCLUIDO");
      await archiveMatter(matterArchived.id);

      await setMatterOpenedAt(matterOpen.id, "2026-01-01T09:00:00.000Z");
      await setMatterOpenedAt(matterInProgress.id, "2026-01-02T09:00:00.000Z");
      await setMatterOpenedAt(matterDone.id, "2026-01-03T09:00:00.000Z");
      await setMatterOpenedAt(matterArchived.id, "2026-01-05T09:00:00.000Z");
    });

    await runWithTenant(contextOwnerA, async () => {
      const summary = await getDashboardSummary();

      expect(summary.hasAnyData).toBe(true);
      expect(summary.totals).toEqual({
        activeClients: 2,
        activeMatters: 2,
      });
      expect(summary.recentClients.map((client) => client.name)).toEqual([
        "Cliente Ativo Novo",
        "Cliente Ativo Antigo",
      ]);
      expect(summary.recentClients.map((client) => client.id)).toEqual([
        clientNewId,
        clientOldId,
      ]);
      expect(summary.recentClients.map((client) => client.id)).not.toContain(
        archivedClientId,
      );
      expect(summary.recentMatters.map((matter) => matter.title)).toEqual([
        "Atendimento concluído",
        "Atendimento em andamento",
        "Atendimento aberto",
      ]);
      expect(summary.recentMatters.map((matter) => matter.id)).toEqual([
        matterDoneId,
        matterInProgressId,
        matterOpenId,
      ]);
      expect(summary.recentMatters.map((matter) => matter.id)).not.toContain(
        matterArchivedId,
      );
      expect(summary.recentMatters.map((matter) => matter.status)).toEqual([
        "CONCLUIDO",
        "EM_ANDAMENTO",
        "ABERTO",
      ]);
      expect(summary.recentMatters[0]?.client).toEqual({
        id: clientOldId,
        name: "Cliente Ativo Antigo",
      });
    });
  });

  it("limita os itens recentes a cinco registros", async () => {
    await runWithTenant(contextOwnerA, async () => {
      let clientId = "";

      for (let index = 0; index < 6; index += 1) {
        const client = await createClient({
          personType: "FISICA",
          name: `Cliente ${index}`,
        });

        if (index === 0) {
          clientId = client.id;
        }

        await setClientCreatedAt(
          client.id,
          `2026-02-0${index + 1}T10:00:00.000Z`,
        );
      }

      for (let index = 0; index < 6; index += 1) {
        const matter = await createMatter({
          clientId,
          title: `Atendimento ${index}`,
        });

        await setMatterOpenedAt(
          matter.id,
          `2026-02-0${index + 1}T09:00:00.000Z`,
        );
      }

      const summary = await getDashboardSummary();

      expect(summary.totals).toEqual({
        activeClients: 6,
        activeMatters: 6,
      });
      expect(summary.recentClients.map((client) => client.name)).toEqual([
        "Cliente 5",
        "Cliente 4",
        "Cliente 3",
        "Cliente 2",
        "Cliente 1",
      ]);
      expect(summary.recentMatters.map((matter) => matter.title)).toEqual([
        "Atendimento 5",
        "Atendimento 4",
        "Atendimento 3",
        "Atendimento 2",
        "Atendimento 1",
      ]);
    });
  });

  it("só deixa de ter dados quando não existe nenhum registro, nem arquivado", async () => {
    await runWithTenant(contextOwnerB, async () => {
      const emptySummary = await getDashboardSummary();
      expect(emptySummary).toEqual({
        hasAnyData: false,
        totals: {
          activeClients: 0,
          activeMatters: 0,
        },
        recentClients: [],
        recentMatters: [],
      });

      const client = await createClient({
        personType: "FISICA",
        name: "Cliente arquivado",
      });
      const matter = await createMatter({
        clientId: client.id,
        title: "Atendimento arquivado",
      });
      await archiveMatter(matter.id);
      await archiveClient(client.id);

      const archivedSummary = await getDashboardSummary();
      expect(archivedSummary).toEqual({
        hasAnyData: true,
        totals: {
          activeClients: 0,
          activeMatters: 0,
        },
        recentClients: [],
        recentMatters: [],
      });
    });
  });

  it("considera formulário arquivado como registro existente para o estado vazio", async () => {
    await runWithTenant(contextOwnerB, async () => {
      const form = await createForm({ name: "Formulário arquivado" });
      await archiveForm(form.id);

      const summary = await getDashboardSummary();

      expect(summary).toEqual({
        hasAnyData: true,
        totals: {
          activeClients: 0,
          activeMatters: 0,
        },
        recentClients: [],
        recentMatters: [],
      });
    });
  });

  it("isola os dados do Painel entre organizações", async () => {
    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente exclusivo A",
      });
      await createMatter({
        clientId: client.id,
        title: "Atendimento exclusivo A",
      });
    });

    await runWithTenant(contextOwnerB, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente exclusivo B",
      });
      const secondClient = await createClient({
        personType: "JURIDICA",
        name: "Cliente exclusivo B 2",
      });
      await createMatter({
        clientId: client.id,
        title: "Atendimento exclusivo B",
      });

      const summaryB = await getDashboardSummary();

      expect(summaryB.totals).toEqual({
        activeClients: 2,
        activeMatters: 1,
      });
      expect(summaryB.recentClients.map((item) => item.name).sort()).toEqual([
        "Cliente exclusivo B",
        "Cliente exclusivo B 2",
      ]);
      expect(summaryB.recentMatters.map((item) => item.title)).toEqual([
        "Atendimento exclusivo B",
      ]);
      expect(summaryB.recentMatters[0]?.client.id).toBe(client.id);
      expect(secondClient.id).not.toBe(client.id);
    });

    await runWithTenant(contextOwnerA, async () => {
      const summaryA = await getDashboardSummary();

      expect(summaryA.totals).toEqual({
        activeClients: 1,
        activeMatters: 1,
      });
      expect(summaryA.recentClients.map((item) => item.name)).toEqual([
        "Cliente exclusivo A",
      ]);
      expect(summaryA.recentMatters.map((item) => item.title)).toEqual([
        "Atendimento exclusivo A",
      ]);
    });
  });
});
