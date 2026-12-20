import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prismaBase } from "@/lib/prisma";
import {
  MissingTenantContextError,
  runWithTenant,
  type TenantContext,
} from "@/lib/tenant-context";
import { tenantDb, UnsupportedTenantModelError } from "@/lib/tenant-prisma";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let userAId: string;
let userBId: string;
let contextA: TenantContext;
let contextB: TenantContext;
let clientA1Id: string;
let clientA2Id: string;
let clientBId: string;

beforeAll(async () => {
  const userA = await prismaBase.user.create({
    data: { name: "Usuário A", email: `tenant-a-${suffix}@exemplo.com` },
    select: { id: true },
  });
  const userB = await prismaBase.user.create({
    data: { name: "Usuário B", email: `tenant-b-${suffix}@exemplo.com` },
    select: { id: true },
  });
  const orgA = await prismaBase.organization.create({
    data: { name: `Escritório A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Escritório B ${suffix}` },
    select: { id: true },
  });

  await prismaBase.membership.createMany({
    data: [
      { userId: userA.id, organizationId: orgA.id, role: "OWNER" },
      { userId: userB.id, organizationId: orgB.id, role: "OWNER" },
    ],
  });

  userAId = userA.id;
  userBId = userB.id;
  orgAId = orgA.id;
  orgBId = orgB.id;
  contextA = { organizationId: orgAId, userId: userAId, role: "OWNER" };
  contextB = { organizationId: orgBId, userId: userBId, role: "OWNER" };
});

beforeEach(async () => {
  await prismaBase.client.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });

  const clientA1 = await prismaBase.client.create({
    data: { organizationId: orgAId, personType: "FISICA", name: "Cliente A1" },
    select: { id: true },
  });
  const clientA2 = await prismaBase.client.create({
    data: { organizationId: orgAId, personType: "FISICA", name: "Cliente A2" },
    select: { id: true },
  });
  const clientB = await prismaBase.client.create({
    data: { organizationId: orgBId, personType: "FISICA", name: "Cliente B" },
    select: { id: true },
  });

  clientA1Id = clientA1.id;
  clientA2Id = clientA2.id;
  clientBId = clientB.id;
});

afterAll(async () => {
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
    where: { id: { in: [userAId, userBId] } },
  });
  await prismaBase.$disconnect();
});

describe("isolamento multi-tenant com Postgres real", () => {
  it("tenantDb() falha quando chamado fora de um contexto de tenant", () => {
    expect(() => tenantDb()).toThrow(MissingTenantContextError);
  });

  it("usuário A não lê dados da organização B", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      const clients = await db.client.findMany({ orderBy: { name: "asc" } });
      expect(clients.map((client) => client.id).sort()).toEqual(
        [clientA1Id, clientA2Id].sort(),
      );

      const byIdFromB = await db.client.findUnique({
        where: { id: clientBId },
      });
      expect(byIdFromB).toBeNull();

      await expect(
        db.client.findUniqueOrThrow({ where: { id: clientBId } }),
      ).rejects.toThrow();

      const byNameFromB = await db.client.findFirst({
        where: { name: "Cliente B" },
      });
      expect(byNameFromB).toBeNull();

      const filteredByB = await db.client.findMany({
        where: { organizationId: orgBId },
      });
      expect(filteredByB).toEqual([]);

      expect(await db.client.count()).toBe(2);
      expect(await db.client.count({ where: { organizationId: orgBId } })).toBe(
        0,
      );
      expect(await db.client.count({ where: { id: clientBId } })).toBe(0);

      const memberships = await db.membership.findMany();
      expect(
        memberships.map((membership) => membership.organizationId),
      ).toEqual([orgAId]);
    });
  });

  it("tenantDb() recusa models de sistema com erro explícito", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(db.user.findMany()).rejects.toBeInstanceOf(
        UnsupportedTenantModelError,
      );
      await expect(db.organization.findMany()).rejects.toBeInstanceOf(
        UnsupportedTenantModelError,
      );
    });
  });

  it("usuário A não edita dados da organização B", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.client.update({
          where: { id: clientBId },
          data: { name: "Alterado por A" },
        }),
      ).rejects.toThrow();

      await expect(
        db.client.update({
          where: { id: clientBId, organizationId: orgBId },
          data: { name: "Alterado por A" },
        }),
      ).rejects.toThrow();

      const manyResult = await db.client.updateMany({
        where: { id: clientBId },
        data: { name: "Alterado por A" },
      });
      expect(manyResult.count).toBe(0);

      const resultWithOrgB = await db.client.updateMany({
        where: { organizationId: orgBId },
        data: { name: "Alterado por A" },
      });
      expect(resultWithOrgB.count).toBe(0);

      const fromB = await prismaBase.client.findUnique({
        where: { id: clientBId },
      });
      expect(fromB?.name).toBe("Cliente B");

      const updatedOwn = await db.client.update({
        where: { id: clientA1Id },
        data: { name: "Cliente A1 editado", organizationId: orgBId },
      });
      expect(updatedOwn.name).toBe("Cliente A1 editado");
      expect(updatedOwn.organizationId).toBe(orgAId);

      const ownInDb = await prismaBase.client.findUnique({
        where: { id: clientA1Id },
      });
      expect(ownInDb?.organizationId).toBe(orgAId);
    });
  });

  it("usuário A não apaga dados da organização B", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.client.delete({ where: { id: clientBId } }),
      ).rejects.toThrow();

      const manyResult = await db.client.deleteMany({
        where: { id: clientBId },
      });
      expect(manyResult.count).toBe(0);

      const resultWithOrgB = await db.client.deleteMany({
        where: { organizationId: orgBId },
      });
      expect(resultWithOrgB.count).toBe(0);

      const fromB = await prismaBase.client.findUnique({
        where: { id: clientBId },
      });
      expect(fromB).not.toBeNull();

      const deletedOwn = await db.client.delete({
        where: { id: clientA1Id },
      });
      expect(deletedOwn.id).toBe(clientA1Id);

      const remaining = await db.client.findMany();
      expect(remaining.map((client) => client.id)).toEqual([clientA2Id]);
    });
  });

  it("tenantDb() injeta organization_id em create e sobrescreve valor do chamador", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      const createdWithCallerOrg = await db.client.create({
        data: {
          personType: "FISICA",
          name: "Criado com org do caller",
          organizationId: orgBId,
        },
      });
      expect(createdWithCallerOrg.organizationId).toBe(orgAId);

      const createdWithoutOrg = await db.client.create({
        data: { personType: "FISICA", name: "Criado sem org" },
      } as unknown as Prisma.ClientCreateArgs);
      expect(createdWithoutOrg.organizationId).toBe(orgAId);

      const fromDb = await prismaBase.client.findMany({
        where: {
          id: { in: [createdWithCallerOrg.id, createdWithoutOrg.id] },
        },
        orderBy: { name: "asc" },
      });
      expect(fromDb.every((client) => client.organizationId === orgAId)).toBe(
        true,
      );

      const countedInA = await db.client.count();
      expect(countedInA).toBe(4);
    });
  });

  it("tenantDb() injeta organization_id em createMany", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      const result = await db.client.createMany({
        data: [
          { personType: "FISICA", name: "Em lote 1", organizationId: orgBId },
          { personType: "FISICA", name: "Em lote 2", organizationId: orgBId },
        ],
      });
      expect(result.count).toBe(2);

      const created = await prismaBase.client.findMany({
        where: { name: { startsWith: "Em lote" } },
      });
      expect(created).toHaveLength(2);
      expect(created.every((client) => client.organizationId === orgAId)).toBe(
        true,
      );
    });
  });

  it("tenantDb() aplica escopo em upsert e dentro de transações", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      const upserted = await db.client.upsert({
        where: { id: `upsert-${suffix}` },
        create: {
          id: `upsert-${suffix}`,
          personType: "FISICA",
          name: "Upsert novo",
          organizationId: orgBId,
        },
        update: { name: "Não deveria atualizar" },
      });
      expect(upserted.organizationId).toBe(orgAId);
      expect(upserted.name).toBe("Upsert novo");

      const updated = await db.client.upsert({
        where: { id: clientA1Id },
        create: {
          personType: "FISICA",
          name: "Não deveria criar",
          organizationId: orgBId,
        },
        update: {
          name: "Atualizado via upsert",
          organizationId: orgBId,
        },
      });
      expect(updated.name).toBe("Atualizado via upsert");
      expect(updated.organizationId).toBe(orgAId);

      const transactionResult = await db.$transaction(async (tx) => {
        const visible = await tx.client.findMany();
        const updateFromB = await tx.client.updateMany({
          where: { id: clientBId },
          data: { name: "Alterado em transação" },
        });

        return { visible, updateFromBCount: updateFromB.count };
      });

      expect(
        transactionResult.visible
          .map((client) => client.id)
          .filter((id) => id !== `upsert-${suffix}`)
          .sort(),
      ).toEqual([clientA1Id, clientA2Id].sort());
      expect(transactionResult.updateFromBCount).toBe(0);

      const fromB = await prismaBase.client.findUnique({
        where: { id: clientBId },
      });
      expect(fromB?.name).toBe("Cliente B");
    });
  });

  it("contextos concorrentes de organizações diferentes permanecem isolados", async () => {
    const [idsFromA, idsFromB] = await Promise.all([
      runWithTenant(contextA, async () => {
        await Promise.resolve();
        return (await tenantDb().client.findMany()).map((client) => client.id);
      }),
      runWithTenant(contextB, async () => {
        await Promise.resolve();
        return (await tenantDb().client.findMany()).map((client) => client.id);
      }),
    ]);

    expect(idsFromA.sort()).toEqual([clientA1Id, clientA2Id].sort());
    expect(idsFromB).toEqual([clientBId]);
  });
});
