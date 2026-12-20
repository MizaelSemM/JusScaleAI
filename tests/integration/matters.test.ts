import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prismaBase } from "@/lib/prisma";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import {
  NestedTenantWriteError,
  tenantDb,
  UnsupportedTenantRelationFilterError,
} from "@/lib/tenant-prisma";
import {
  ClientArchivedError,
  ClientNotFoundError,
  ForbiddenError,
  InvalidMatterStatusTransitionError,
  MatterArchivedError,
  MatterNotFoundError,
} from "@/server/errors";
import { archiveClient, createClient } from "@/server/services/clients";
import {
  archiveMatter,
  changeStatus,
  createMatter,
  getMatter,
  listMatters,
  updateMatter,
} from "@/server/services/matters";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let ownerAId: string;
let memberAId: string;
let adminAId: string;
let ownerBId: string;
let contextOwnerA: TenantContext;
let contextMemberA: TenantContext;
let contextAdminA: TenantContext;
let contextOwnerB: TenantContext;

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner A", email: email("matters-owner-a") },
    select: { id: true },
  });
  const memberA = await prismaBase.user.create({
    data: { name: "Member A", email: email("matters-member-a") },
    select: { id: true },
  });
  const adminA = await prismaBase.user.create({
    data: { name: "Admin A", email: email("matters-admin-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner B", email: email("matters-owner-b") },
    select: { id: true },
  });

  const orgA = await prismaBase.organization.create({
    data: { name: `Matters Org A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Matters Org B ${suffix}` },
    select: { id: true },
  });

  await prismaBase.membership.createMany({
    data: [
      { userId: ownerA.id, organizationId: orgA.id, role: "OWNER" },
      { userId: memberA.id, organizationId: orgA.id, role: "MEMBER" },
      { userId: adminA.id, organizationId: orgA.id, role: "ADMIN" },
      { userId: ownerB.id, organizationId: orgB.id, role: "OWNER" },
    ],
  });

  orgAId = orgA.id;
  orgBId = orgB.id;
  ownerAId = ownerA.id;
  memberAId = memberA.id;
  adminAId = adminA.id;
  ownerBId = ownerB.id;

  contextOwnerA = {
    organizationId: orgAId,
    userId: ownerAId,
    role: "OWNER",
  };
  contextMemberA = {
    organizationId: orgAId,
    userId: memberAId,
    role: "MEMBER",
  };
  contextAdminA = {
    organizationId: orgAId,
    userId: adminAId,
    role: "ADMIN",
  };
  contextOwnerB = {
    organizationId: orgBId,
    userId: ownerBId,
    role: "OWNER",
  };
});

beforeEach(async () => {
  await prismaBase.matter.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.client.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
});

afterAll(async () => {
  await prismaBase.matter.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.client.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.membership.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.organization.deleteMany({
    where: { id: { in: [orgAId, orgBId] } },
  });
  await prismaBase.user.deleteMany({
    where: {
      id: { in: [ownerAId, memberAId, adminAId, ownerBId] },
    },
  });
  await prismaBase.$disconnect();
});

describe("CRM — atendimentos (Matter) com Postgres real", () => {
  it("cria, busca, edita e transiciona status de atendimento da própria organização", async () => {
    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Maria Silva",
        document: "529.982.247-25",
      });

      const created = await createMatter({
        clientId: ` ${client.id} `,
        title: "  Revisão de contrato  ",
        description: "  Analisar cláusulas  ",
        area: "  Trabalhista  ",
      });

      expect(created.organizationId).toBe(orgAId);
      expect(created.clientId).toBe(client.id);
      expect(created.title).toBe("Revisão de contrato");
      expect(created.description).toBe("Analisar cláusulas");
      expect(created.area).toBe("Trabalhista");
      expect(created.status).toBe("ABERTO");
      expect(created.openedAt).toBeInstanceOf(Date);
      expect(created.closedAt).toBeNull();
      expect(created.archivedAt).toBeNull();

      const fetched = await getMatter(created.id);
      expect(fetched.id).toBe(created.id);
      expect(fetched.client).toEqual({
        id: client.id,
        name: "Maria Silva",
        personType: "FISICA",
        document: "52998224725",
      });

      const listed = await listMatters({});
      expect(listed.total).toBe(1);
      expect(listed.items[0]?.id).toBe(created.id);
      expect(listed.items[0]?.client.name).toBe("Maria Silva");

      const updated = await updateMatter(created.id, {
        title: "  Revisão de contrato atualizada ",
        description: "   ",
        area: "",
      });
      expect(updated.title).toBe("Revisão de contrato atualizada");
      expect(updated.description).toBeNull();
      expect(updated.area).toBeNull();

      const inProgress = await changeStatus(created.id, "EM_ANDAMENTO");
      expect(inProgress.status).toBe("EM_ANDAMENTO");
      expect(inProgress.closedAt).toBeNull();

      const completed = await changeStatus(created.id, "CONCLUIDO");
      expect(completed.status).toBe("CONCLUIDO");
      expect(completed.closedAt).toBeInstanceOf(Date);

      await expect(
        changeStatus(created.id, "AGUARDANDO_CLIENTE"),
      ).rejects.toBeInstanceOf(InvalidMatterStatusTransitionError);

      const reopened = await changeStatus(created.id, "EM_ANDAMENTO");
      expect(reopened.status).toBe("EM_ANDAMENTO");
      expect(reopened.closedAt).toBeNull();
    });
  });

  it("rejeita clientId de outra organização na aplicação e pela FK composta no banco", async () => {
    let clientAId = "";
    let clientBId = "";

    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente A",
      });
      clientAId = client.id;
    });

    await runWithTenant(contextOwnerB, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente B",
      });
      clientBId = client.id;
    });

    await runWithTenant(contextOwnerA, async () => {
      await expect(
        createMatter({
          clientId: clientBId,
          title: "Atendimento cross-org",
        }),
      ).rejects.toBeInstanceOf(ClientNotFoundError);
    });

    await expect(
      prismaBase.matter.create({
        data: {
          organizationId: orgAId,
          clientId: clientBId,
          title: "Atendimento cross-org via banco",
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      prismaBase.matter.create({
        data: {
          organizationId: orgBId,
          clientId: clientAId,
          title: "Atendimento cross-org invertido",
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    expect(
      await prismaBase.matter.count({
        where: { organizationId: { in: [orgAId, orgBId] } },
      }),
    ).toBe(0);
  });

  it("rejeita novos atendimentos para cliente arquivado", async () => {
    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente Arquivado",
      });
      await archiveClient(client.id);

      await expect(
        createMatter({
          clientId: client.id,
          title: "Não deveria criar",
        }),
      ).rejects.toBeInstanceOf(ClientArchivedError);
    });

    expect(
      await prismaBase.matter.count({
        where: { organizationId: orgAId },
      }),
    ).toBe(0);
  });

  it("isola atendimentos entre organizações sem revelar existência", async () => {
    let matterAId = "";
    let matterBId = "";
    let clientAId = "";
    let clientBId = "";

    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente exclusivo A",
      });
      clientAId = client.id;
      const matter = await createMatter({
        clientId: client.id,
        title: "Atendimento exclusivo A",
      });
      matterAId = matter.id;
    });

    await runWithTenant(contextOwnerB, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente exclusivo B",
      });
      clientBId = client.id;
      const matter = await createMatter({
        clientId: client.id,
        title: "Atendimento exclusivo B",
      });
      matterBId = matter.id;
    });

    await runWithTenant(contextOwnerA, async () => {
      await expect(getMatter(matterBId)).rejects.toBeInstanceOf(
        MatterNotFoundError,
      );
      await expect(
        updateMatter(matterBId, { title: "Tentativa de alteração" }),
      ).rejects.toBeInstanceOf(MatterNotFoundError);
      await expect(
        changeStatus(matterBId, "EM_ANDAMENTO"),
      ).rejects.toBeInstanceOf(MatterNotFoundError);
      await expect(archiveMatter(matterBId)).rejects.toBeInstanceOf(
        MatterNotFoundError,
      );

      const listed = await listMatters({});
      expect(listed.total).toBe(1);
      expect(listed.items.map((matter) => matter.id)).toEqual([matterAId]);

      const filteredByForeignClient = await listMatters({
        clientId: clientBId,
      });
      expect(filteredByForeignClient.items).toEqual([]);
      expect(filteredByForeignClient.total).toBe(0);

      const ownClientList = await listMatters({ clientId: clientAId });
      expect(ownClientList.items.map((matter) => matter.id)).toEqual([
        matterAId,
      ]);
    });

    const fromB = await prismaBase.matter.findUnique({
      where: { id: matterBId },
    });
    expect(fromB?.title).toBe("Atendimento exclusivo B");
    expect(fromB?.status).toBe("ABERTO");
    expect(fromB?.archivedAt).toBeNull();
  });

  it("permite que MEMBER crie/edite/mude status, mas só OWNER/ADMIN arquivam e alterações são bloqueadas após arquivar", async () => {
    let clientId = "";
    let matterId = "";

    await runWithTenant(contextMemberA, async () => {
      const client = await createClient({
        personType: "JURIDICA",
        name: "Empresa Exemplo Ltda",
      });
      clientId = client.id;

      const created = await createMatter({
        clientId,
        title: "Atendimento do Member",
        area: "Previdenciário",
      });
      matterId = created.id;

      const updated = await updateMatter(matterId, {
        title: "Atendimento do Member Editado",
        description: "Descrição atualizada",
        area: "Trabalhista",
      });
      expect(updated.title).toBe("Atendimento do Member Editado");

      const statusChanged = await changeStatus(matterId, "AGUARDANDO_CLIENTE");
      expect(statusChanged.status).toBe("AGUARDANDO_CLIENTE");

      await expect(archiveMatter(matterId)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    const stillOpen = await prismaBase.matter.findUnique({
      where: { id: matterId },
    });
    expect(stillOpen?.archivedAt).toBeNull();
    expect(stillOpen?.status).toBe("AGUARDANDO_CLIENTE");

    await runWithTenant(contextAdminA, async () => {
      const archived = await archiveMatter(matterId);
      expect(archived.status).toBe("ARQUIVADO");
      expect(archived.archivedAt).toBeInstanceOf(Date);

      await expect(
        updateMatter(matterId, { title: "Não pode editar arquivado" }),
      ).rejects.toBeInstanceOf(MatterArchivedError);
      await expect(
        changeStatus(matterId, "EM_ANDAMENTO"),
      ).rejects.toBeInstanceOf(MatterArchivedError);

      const archivedAgain = await archiveMatter(matterId);
      expect(archivedAgain.archivedAt).toEqual(archived.archivedAt);
    });

    await runWithTenant(contextOwnerA, async () => {
      const archivedList = await listMatters({ status: "ARQUIVADO" });
      expect(archivedList.items.map((matter) => matter.id)).toEqual([matterId]);

      const activeList = await listMatters({ status: "ABERTO" });
      expect(activeList.items).toEqual([]);
    });

    const archived = await prismaBase.matter.findUnique({
      where: { id: matterId },
    });
    expect(archived?.status).toBe("ARQUIVADO");
    expect(archived?.archivedAt).toBeInstanceOf(Date);
    expect(archived?.clientId).toBe(clientId);
  });

  it("lista com busca, filtro por cliente/status e paginação reais", async () => {
    await runWithTenant(contextOwnerA, async () => {
      const firstClient = await createClient({
        personType: "FISICA",
        name: "Ana Paula",
      });
      const secondClient = await createClient({
        personType: "FISICA",
        name: "Bruno Costa",
      });

      const first = await createMatter({
        clientId: firstClient.id,
        title: "Ação previdenciária",
        description: "Revisão de benefício",
        area: "Previdenciário",
      });
      const second = await createMatter({
        clientId: secondClient.id,
        title: "Reclamação trabalhista",
        description: "Verbas rescisórias",
        area: "Trabalhista",
      });
      const third = await createMatter({
        clientId: firstClient.id,
        title: "Contrato de honorários",
        area: "Cível",
      });
      await changeStatus(third.id, "CONCLUIDO");

      const byTitle = await listMatters({ search: "previdenciária" });
      expect(byTitle.items.map((matter) => matter.id)).toEqual([first.id]);

      const byDescription = await listMatters({ search: "rescisórias" });
      expect(byDescription.items.map((matter) => matter.id)).toEqual([
        second.id,
      ]);

      const byArea = await listMatters({ search: "cível" });
      expect(byArea.items.map((matter) => matter.id)).toEqual([third.id]);

      const byClient = await listMatters({ clientId: firstClient.id });
      expect(byClient.items.map((matter) => matter.id).sort()).toEqual(
        [first.id, third.id].sort(),
      );

      const byStatus = await listMatters({ status: "CONCLUIDO" });
      expect(byStatus.items.map((matter) => matter.id)).toEqual([third.id]);

      const pageOne = await listMatters({
        page: 1,
        pageSize: 2,
      });
      expect(pageOne.total).toBe(3);
      expect(pageOne.totalPages).toBe(2);
      expect(pageOne.items).toHaveLength(2);

      const pageTwo = await listMatters({
        page: 2,
        pageSize: 2,
      });
      expect(pageTwo.items).toHaveLength(1);
      expect(
        new Set([
          ...pageOne.items.map((matter) => matter.id),
          ...pageTwo.items.map((matter) => matter.id),
        ]),
      ).toEqual(new Set([first.id, second.id, third.id]));
    });
  });

  it("bloqueia nested connect em Matter e filtros relacionais reais via tenantDb()", async () => {
    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente Guard",
      });
      const db = tenantDb();

      await expect(
        db.matter.create({
          data: {
            clientId: client.id,
            title: "Nested connect",
            client: { connect: { id: client.id } },
          } as never,
        }),
      ).rejects.toBeInstanceOf(NestedTenantWriteError);

      expect(
        await db.matter.count({ where: { title: "Nested connect" } }),
      ).toBe(0);

      const valid = await db.matter.create({
        data: {
          clientId: client.id,
          title: "Somente escalar",
        },
      } as unknown as Prisma.MatterCreateArgs);

      await expect(
        db.matter.findMany({
          where: { client: { id: client.id } } as never,
        }),
      ).rejects.toBeInstanceOf(UnsupportedTenantRelationFilterError);

      const scalarFilter = await db.matter.findMany({
        where: { clientId: client.id },
      });
      expect(scalarFilter.map((matter) => matter.id)).toEqual([valid.id]);
    });
  });
});
