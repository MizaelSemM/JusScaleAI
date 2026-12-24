import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prismaBase } from "@/lib/prisma";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  AuditError,
  ClientDocumentInUseError,
  ForbiddenError,
} from "@/server/errors";
import {
  listAuditActors,
  listAuditLogs,
  recordAudit,
} from "@/server/services/audit";
import {
  archiveClient,
  createClient,
  restoreClient,
  updateClient,
} from "@/server/services/clients";
import {
  archiveMatter,
  changeStatus,
  createMatter,
  updateMatter,
} from "@/server/services/matters";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let ownerAId: string;
let adminAId: string;
let memberAId: string;
let ownerBId: string;
let contextOwnerA: TenantContext;
let contextAdminA: TenantContext;
let contextMemberA: TenantContext;
let contextOwnerB: TenantContext;

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner A", email: email("audit-owner-a") },
    select: { id: true },
  });
  const adminA = await prismaBase.user.create({
    data: { name: "Admin A", email: email("audit-admin-a") },
    select: { id: true },
  });
  const memberA = await prismaBase.user.create({
    data: { name: "Member A", email: email("audit-member-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner B", email: email("audit-owner-b") },
    select: { id: true },
  });

  const orgA = await prismaBase.organization.create({
    data: { name: `Auditoria Org A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Auditoria Org B ${suffix}` },
    select: { id: true },
  });

  await prismaBase.membership.createMany({
    data: [
      { userId: ownerA.id, organizationId: orgA.id, role: "OWNER" },
      { userId: adminA.id, organizationId: orgA.id, role: "ADMIN" },
      { userId: memberA.id, organizationId: orgA.id, role: "MEMBER" },
      { userId: ownerB.id, organizationId: orgB.id, role: "OWNER" },
    ],
  });

  orgAId = orgA.id;
  orgBId = orgB.id;
  ownerAId = ownerA.id;
  adminAId = adminA.id;
  memberAId = memberA.id;
  ownerBId = ownerB.id;

  contextOwnerA = {
    organizationId: orgAId,
    userId: ownerAId,
    role: "OWNER",
  };
  contextAdminA = {
    organizationId: orgAId,
    userId: adminAId,
    role: "ADMIN",
  };
  contextMemberA = {
    organizationId: orgAId,
    userId: memberAId,
    role: "MEMBER",
  };
  contextOwnerB = {
    organizationId: orgBId,
    userId: ownerBId,
    role: "OWNER",
  };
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
      id: { in: [ownerAId, adminAId, memberAId, ownerBId] },
    },
  });
  await prismaBase.$disconnect();
});

describe("Auditoria (AuditLog) com Postgres real", () => {
  it("registra mutações de clientes e atendimentos sem PII, com organização e ator corretos", async () => {
    const clientEmail = "auditoria-sem-pii@exemplo.com";
    const clientName = "Cliente Auditoria Sem PII";
    const clientNameUpdated = "Cliente Auditoria Atualizado";
    const clientNotes = "Observação sensível exclusiva";
    const matterTitle = "Título sensível exclusivo";
    const matterDescription = "Descrição sensível exclusiva";
    const matterArea = "Área sensível exclusiva";
    let clientId = "";
    let matterId = "";

    await runWithTenant(contextOwnerA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: clientName,
        email: clientEmail,
        phone: "+55 (11) 91234-5678",
        document: "529.982.247-25",
        notes: clientNotes,
      });
      clientId = client.id;

      await updateClient(client.id, {
        personType: "FISICA",
        name: clientNameUpdated,
        email: clientEmail,
        phone: "11912345678",
        document: "529.982.247-25",
        notes: clientNotes,
      });
      await archiveClient(client.id);
      await restoreClient(client.id);

      const matter = await createMatter({
        clientId: client.id,
        title: matterTitle,
        description: matterDescription,
        area: matterArea,
      });
      matterId = matter.id;

      await updateMatter(matter.id, {
        title: `${matterTitle} atualizado`,
        description: `${matterDescription} atualizada`,
        area: "",
      });
      await changeStatus(matter.id, "EM_ANDAMENTO");
      await changeStatus(matter.id, "CONCLUIDO");
      await archiveMatter(matter.id);
    });

    const logs = await prismaBase.auditLog.findMany({
      where: {
        organizationId: orgAId,
        entityId: { in: [clientId, matterId] },
      },
    });

    expect(logs.map((log) => log.action).sort()).toEqual(
      [
        "client.created",
        "client.updated",
        "client.archived",
        "client.restored",
        "matter.created",
        "matter.updated",
        "matter.status_changed",
        "matter.status_changed",
        "matter.archived",
      ].sort(),
    );
    expect(logs).toHaveLength(9);
    expect(
      logs.every(
        (log) =>
          log.organizationId === orgAId &&
          log.actorUserId === ownerAId &&
          log.requestId === null,
      ),
    ).toBe(true);

    const byAction = (action: string) =>
      logs.filter((log) => log.action === action);

    expect(byAction("client.created")[0]?.entityType).toBe("client");
    expect(byAction("client.created")[0]?.changedFields).toEqual([
      "document",
      "email",
      "name",
      "notes",
      "personType",
      "phone",
    ]);
    expect(byAction("client.updated")[0]?.changedFields).toEqual(["name"]);
    expect(byAction("client.archived")[0]?.changedFields).toEqual([
      "archivedAt",
    ]);
    expect(byAction("client.restored")[0]?.changedFields).toEqual([
      "archivedAt",
    ]);

    expect(byAction("matter.created")[0]?.entityType).toBe("matter");
    expect(byAction("matter.created")[0]?.changedFields).toEqual([
      "area",
      "clientId",
      "description",
      "title",
    ]);
    expect(byAction("matter.updated")[0]?.changedFields).toEqual([
      "area",
      "description",
      "title",
    ]);
    const statusLogs = byAction("matter.status_changed");
    expect(statusLogs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          metadata: { fromStatus: "ABERTO", toStatus: "EM_ANDAMENTO" },
          changedFields: ["status"],
        }),
        expect.objectContaining({
          metadata: { fromStatus: "EM_ANDAMENTO", toStatus: "CONCLUIDO" },
          changedFields: ["closedAt", "status"],
        }),
      ]),
    );
    expect(byAction("matter.archived")[0]?.changedFields).toEqual([
      "archivedAt",
      "status",
    ]);

    const serializedLogs = JSON.stringify(logs);
    const sensitiveValues = [
      clientName,
      clientNameUpdated,
      clientEmail,
      "11912345678",
      "52998224725",
      clientNotes,
      matterTitle,
      matterDescription,
      matterArea,
    ];

    for (const value of sensitiveValues) {
      expect(serializedLogs).not.toContain(value);
    }
  });

  it("audita MEMBER como ator e bloqueia leitura da listagem para MEMBER", async () => {
    let clientId = "";
    let matterId = "";

    await runWithTenant(contextMemberA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente Criado por Member",
      });
      clientId = client.id;
      const matter = await createMatter({
        clientId: client.id,
        title: "Atendimento Criado por Member",
      });
      matterId = matter.id;
    });

    const logs = await prismaBase.auditLog.findMany({
      where: {
        organizationId: orgAId,
        entityId: { in: [clientId, matterId] },
      },
    });
    expect(logs).toHaveLength(2);
    expect(
      logs.every(
        (log) => log.organizationId === orgAId && log.actorUserId === memberAId,
      ),
    ).toBe(true);

    await runWithTenant(contextMemberA, async () => {
      await expect(listAuditLogs({})).rejects.toBeInstanceOf(ForbiddenError);
      await expect(listAuditActors()).rejects.toBeInstanceOf(ForbiddenError);
    });

    await runWithTenant(contextOwnerA, async () => {
      const byActor = await listAuditLogs({ actorUserId: memberAId });
      expect(byActor.total).toBe(2);
      expect(
        byActor.items.every(
          (log) =>
            log.actorUserId === memberAId && log.organizationId === orgAId,
        ),
      ).toBe(true);

      const matters = await listAuditLogs({
        actorUserId: memberAId,
        entityType: "matter",
      });
      expect(matters.items.map((log) => log.action)).toEqual([
        "matter.created",
      ]);

      await expect(listAuditActors()).resolves.toEqual(
        expect.arrayContaining([ownerAId, memberAId]),
      );
    });
  });

  it("isola logs entre organizações: org A não lê registros da org B", async () => {
    let clientBId = "";
    let matterBId = "";

    await runWithTenant(contextOwnerB, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente Exclusivo Org B",
      });
      clientBId = client.id;
      const matter = await createMatter({
        clientId: client.id,
        title: "Atendimento Exclusivo Org B",
      });
      matterBId = matter.id;
    });

    const logsB = await prismaBase.auditLog.findMany({
      where: {
        organizationId: orgBId,
        entityId: { in: [clientBId, matterBId] },
      },
    });
    expect(logsB).toHaveLength(2);
    expect(logsB.every((log) => log.organizationId === orgBId)).toBe(true);

    await runWithTenant(contextOwnerA, async () => {
      const logsA = await listAuditLogs({ pageSize: 50 });
      expect(logsA.total).toBeGreaterThan(0);
      expect(logsA.items.every((log) => log.organizationId === orgAId)).toBe(
        true,
      );
      expect(
        logsA.items.some((log) =>
          logsB.some((foreignLog) => foreignLog.id === log.id),
        ),
      ).toBe(false);

      const foreignByActor = await listAuditLogs({ actorUserId: ownerBId });
      expect(foreignByActor.items).toEqual([]);
      expect(foreignByActor.total).toBe(0);

      const foreignByEntity = await listAuditLogs({
        entityType: "client",
        actorUserId: ownerBId,
      });
      expect(foreignByEntity.items).toEqual([]);
      expect(foreignByEntity.total).toBe(0);
    });

    await runWithTenant(contextOwnerB, async () => {
      const ownLogs = await listAuditLogs({});
      expect(ownLogs.total).toBe(2);
      expect(ownLogs.items.every((log) => log.organizationId === orgBId)).toBe(
        true,
      );
    });
  });

  it("filtra por entidade, ator, período e pagina registros", async () => {
    let clientId = "";
    let matterId = "";

    await runWithTenant(contextAdminA, async () => {
      const client = await createClient({
        personType: "FISICA",
        name: "Cliente Filtro Admin",
      });
      clientId = client.id;
      await updateClient(client.id, {
        personType: "FISICA",
        name: "Cliente Filtro Admin Atualizado",
      });

      const matter = await createMatter({
        clientId: client.id,
        title: "Atendimento Filtro Admin",
      });
      matterId = matter.id;
      await changeStatus(matter.id, "EM_ANDAMENTO");
      await archiveMatter(matter.id);
      await archiveClient(client.id);
    });

    await runWithTenant(contextAdminA, async () => {
      const all = await listAuditLogs({ actorUserId: adminAId });
      expect(all.total).toBe(6);
      expect(all.items.every((log) => log.actorUserId === adminAId)).toBe(true);

      const clients = await listAuditLogs({
        actorUserId: adminAId,
        entityType: "client",
      });
      expect(clients.total).toBe(3);
      expect(clients.items.every((log) => log.entityType === "client")).toBe(
        true,
      );

      const matters = await listAuditLogs({
        actorUserId: adminAId,
        entityType: "matter",
      });
      expect(matters.total).toBe(3);
      expect(matters.items.every((log) => log.entityType === "matter")).toBe(
        true,
      );

      const pageOne = await listAuditLogs({
        actorUserId: adminAId,
        page: 1,
        pageSize: 2,
      });
      const pageTwo = await listAuditLogs({
        actorUserId: adminAId,
        page: 2,
        pageSize: 2,
      });
      const pageThree = await listAuditLogs({
        actorUserId: adminAId,
        page: 3,
        pageSize: 2,
      });

      expect(pageOne.total).toBe(6);
      expect(pageOne.totalPages).toBe(3);
      expect(pageOne.items).toHaveLength(2);
      expect(pageTwo.items).toHaveLength(2);
      expect(pageThree.items).toHaveLength(2);
      const allIds = new Set(
        [...pageOne.items, ...pageTwo.items, ...pageThree.items].map(
          (log) => log.id,
        ),
      );
      expect(allIds.size).toBe(6);

      const now = Date.now();
      const inRange = await listAuditLogs({
        actorUserId: adminAId,
        from: new Date(now - 60_000),
        to: new Date(now + 60_000),
      });
      expect(inRange.total).toBe(6);

      const future = await listAuditLogs({
        actorUserId: adminAId,
        from: new Date(now + 60_000),
      });
      expect(future.total).toBe(0);

      const past = await listAuditLogs({
        actorUserId: adminAId,
        to: new Date(now - 60_000),
      });
      expect(past.total).toBe(0);

      const logsForEntities = await prismaBase.auditLog.findMany({
        where: {
          organizationId: orgAId,
          entityId: { in: [clientId, matterId] },
        },
      });
      expect(logsForEntities).toHaveLength(6);
    });
  });

  it("protege AuditLog no banco: UPDATE e DELETE falham pelo trigger append-only", async () => {
    const someLog = await prismaBase.auditLog.findFirst({
      where: { organizationId: orgAId },
    });

    if (!someLog) {
      throw new Error("Esperava ao menos um registro de auditoria da org A.");
    }

    await expect(
      prismaBase.auditLog.update({
        where: { id: someLog.id },
        data: { action: "adulterado" },
      }),
    ).rejects.toThrow(/append-only/);

    await expect(
      prismaBase.auditLog.updateMany({
        where: { id: someLog.id },
        data: { action: "adulterado" },
      }),
    ).rejects.toThrow(/append-only/);

    await expect(
      prismaBase.auditLog.delete({
        where: { id: someLog.id },
      }),
    ).rejects.toThrow(/append-only/);

    await expect(
      prismaBase.auditLog.deleteMany({
        where: { id: someLog.id },
      }),
    ).rejects.toThrow(/append-only/);

    const unchanged = await prismaBase.auditLog.findUnique({
      where: { id: someLog.id },
    });
    expect(unchanged?.action).toBe(someLog.action);
  });

  it("falha de mutação ou de auditoria não deixa registro órfão e reverte a transação", async () => {
    await runWithTenant(contextOwnerA, async () => {
      await createClient({
        personType: "FISICA",
        name: "Cliente Rollback Base",
        document: "111.444.777-35",
      });

      const logsBefore = await prismaBase.auditLog.count({
        where: { organizationId: orgAId },
      });
      const clientsBefore = await prismaBase.client.count({
        where: { organizationId: orgAId },
      });

      await expect(
        createClient({
          personType: "FISICA",
          name: "Cliente Rollback Duplicado",
          document: "111.444.777-35",
        }),
      ).rejects.toBeInstanceOf(ClientDocumentInUseError);

      expect(
        await prismaBase.auditLog.count({
          where: { organizationId: orgAId },
        }),
      ).toBe(logsBefore);

      const db = tenantDb();

      await expect(
        db.$transaction(async (tx) => {
          const created = await tx.client.create({
            data: {
              personType: "FISICA",
              name: "Cliente Rollback Auditoria",
            },
          } as unknown as Prisma.ClientCreateArgs);

          await recordAudit(
            {
              entityType: "client",
              entityId: created.id,
              action: "client.updated",
              changedFields: ["Maria Silva"],
            },
            tx,
          );
        }),
      ).rejects.toBeInstanceOf(AuditError);

      expect(
        await prismaBase.client.count({
          where: { organizationId: orgAId },
        }),
      ).toBe(clientsBefore);
      expect(
        await prismaBase.client.findFirst({
          where: {
            organizationId: orgAId,
            name: "Cliente Rollback Auditoria",
          },
        }),
      ).toBeNull();
      expect(
        await prismaBase.auditLog.count({
          where: { organizationId: orgAId },
        }),
      ).toBe(logsBefore);
    });
  });
});
