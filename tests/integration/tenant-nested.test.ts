import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prismaBase } from "@/lib/prisma";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import {
  NestedTenantWriteError,
  OrganizationReassignmentError,
  tenantDb,
  UnsupportedTenantRelationFilterError,
} from "@/lib/tenant-prisma";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let userAId: string;
let userBId: string;
let membershipAId: string;
let contextA: TenantContext;

beforeAll(async () => {
  const userA = await prismaBase.user.create({
    data: {
      name: "Usuário A",
      email: `nested-a-${suffix}@exemplo.com`,
    },
    select: { id: true },
  });
  const userB = await prismaBase.user.create({
    data: {
      name: "Usuário B",
      email: `nested-b-${suffix}@exemplo.com`,
    },
    select: { id: true },
  });
  const orgA = await prismaBase.organization.create({
    data: { name: `Nested A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Nested B ${suffix}` },
    select: { id: true },
  });

  const membershipA = await prismaBase.membership.create({
    data: {
      userId: userA.id,
      organizationId: orgA.id,
      role: "OWNER",
    },
    select: { id: true },
  });
  await prismaBase.membership.create({
    data: {
      userId: userB.id,
      organizationId: orgB.id,
      role: "OWNER",
    },
  });

  userAId = userA.id;
  userBId = userB.id;
  orgAId = orgA.id;
  orgBId = orgB.id;
  membershipAId = membershipA.id;
  contextA = {
    organizationId: orgAId,
    userId: userAId,
    role: "OWNER",
  };
});

afterAll(async () => {
  await prismaBase.membership.deleteMany({
    where: {
      OR: [
        { organizationId: { in: [orgAId, orgBId] } },
        { userId: { in: [userAId, userBId] } },
      ],
    },
  });
  await prismaBase.user.deleteMany({
    where: { email: { contains: suffix } },
  });
  await prismaBase.organization.deleteMany({
    where: { name: { contains: suffix } },
  });
  await prismaBase.$disconnect();
});

describe("P-05 — bloqueio de nested writes e relações em tenantDb()", () => {
  it("bloqueia connect na relação organization e não cria vínculo em outra organização", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.membership.create({
          data: {
            userId: userAId,
            role: "MEMBER",
            organization: { connect: { id: orgBId } },
          } as never,
        }),
      ).rejects.toBeInstanceOf(OrganizationReassignmentError);

      const membershipsInB = await prismaBase.membership.findMany({
        where: { organizationId: orgBId },
      });
      expect(membershipsInB.map((membership) => membership.userId)).toEqual([
        userBId,
      ]);

      const membershipInA = await prismaBase.membership.findUnique({
        where: { id: membershipAId },
      });
      expect(membershipInA?.organizationId).toBe(orgAId);
      expect(membershipInA?.role).toBe("OWNER");
    });
  });

  it("bloqueia nested create, update e delete em relações reais sem alterar dados", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.membership.update({
          where: { id: membershipAId },
          data: {
            user: {
              update: { name: "Nome alterado por nested write" },
            },
          } as never,
        }),
      ).rejects.toBeInstanceOf(NestedTenantWriteError);

      const createdEmail = `nested-created-${suffix}@exemplo.com`;
      await expect(
        db.membership.create({
          data: {
            userId: userAId,
            organizationId: orgAId,
            role: "MEMBER",
            user: {
              create: { name: "Usuário criado aninhado", email: createdEmail },
            },
          } as never,
        }),
      ).rejects.toBeInstanceOf(NestedTenantWriteError);

      await expect(
        db.membership.update({
          where: { id: membershipAId },
          data: {
            organization: { delete: true },
          } as never,
        }),
      ).rejects.toBeInstanceOf(OrganizationReassignmentError);

      const userA = await prismaBase.user.findUnique({
        where: { id: userAId },
      });
      expect(userA?.name).toBe("Usuário A");

      const nestedUser = await prismaBase.user.findUnique({
        where: { email: createdEmail },
      });
      expect(nestedUser).toBeNull();

      const membershipA = await prismaBase.membership.findUnique({
        where: { id: membershipAId },
      });
      expect(membershipA?.organizationId).toBe(orgAId);
    });
  });

  it("bloqueia connectOrCreate, updateMany e delete aninhados em relations", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.membership.update({
          where: { id: membershipAId },
          data: {
            organization: {
              connectOrCreate: {
                where: { id: orgBId },
                create: { name: `Outra ${suffix}` },
              },
            },
          } as never,
        }),
      ).rejects.toBeInstanceOf(OrganizationReassignmentError);

      await expect(
        db.membership.updateMany({
          where: { id: membershipAId },
          data: {
            user: {
              updateMany: {
                where: { id: userAId },
                data: { name: "Alterado em massa" },
              },
            },
          } as never,
        }),
      ).rejects.toBeInstanceOf(NestedTenantWriteError);

      await expect(
        db.membership.update({
          where: { id: membershipAId },
          data: {
            user: { delete: true },
          } as never,
        }),
      ).rejects.toBeInstanceOf(NestedTenantWriteError);

      const userA = await prismaBase.user.findUnique({
        where: { id: userAId },
      });
      expect(userA?.name).toBe("Usuário A");

      const membershipA = await prismaBase.membership.findUnique({
        where: { id: membershipAId },
      });
      expect(membershipA).not.toBeNull();
      expect(membershipA?.organizationId).toBe(orgAId);
    });
  });

  it("bloqueia nested writes em create e update do upsert", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.membership.upsert({
          where: {
            userId_organizationId: {
              userId: userAId,
              organizationId: orgAId,
            },
          },
          create: {
            userId: userAId,
            organizationId: orgAId,
            role: "MEMBER",
            organization: { connect: { id: orgBId } },
          } as never,
          update: {
            role: "MEMBER",
            user: { update: { name: "Alterado via upsert" } },
          } as never,
        }),
      ).rejects.toBeInstanceOf(OrganizationReassignmentError);

      const membershipA = await prismaBase.membership.findUnique({
        where: { id: membershipAId },
      });
      expect(membershipA?.role).toBe("OWNER");

      await expect(
        db.membership.upsert({
          where: {
            userId_organizationId: {
              userId: userAId,
              organizationId: orgAId,
            },
          },
          create: {
            userId: userAId,
            organizationId: orgAId,
            role: "MEMBER",
          },
          update: {
            user: { update: { name: "Alterado via upsert" } },
          } as never,
        }),
      ).rejects.toBeInstanceOf(NestedTenantWriteError);

      const userA = await prismaBase.user.findUnique({
        where: { id: userAId },
      });
      expect(userA?.name).toBe("Usuário A");
    });
  });

  it("bloqueia filtros por relação no where e mantém operações escalares funcionando", async () => {
    await runWithTenant(contextA, async () => {
      const db = tenantDb();

      await expect(
        db.membership.findMany({
          where: { organization: { id: orgBId } } as never,
        }),
      ).rejects.toBeInstanceOf(UnsupportedTenantRelationFilterError);

      await expect(
        db.membership.findMany({
          where: {
            AND: [{ user: { email: { contains: suffix } } }],
          } as never,
        }),
      ).rejects.toBeInstanceOf(UnsupportedTenantRelationFilterError);

      const ownMemberships = await db.membership.findMany({
        where: {
          organizationId: orgAId,
          role: "OWNER",
        },
      });
      expect(ownMemberships.map((membership) => membership.id)).toEqual([
        membershipAId,
      ]);
    });
  });
});
