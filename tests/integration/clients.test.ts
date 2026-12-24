import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prismaBase } from "@/lib/prisma";
import { resolveActiveOrganization, type AuthContext } from "@/lib/session";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import {
  ClientDocumentInUseError,
  ClientNotFoundError,
  ForbiddenError,
  MissingOrganizationSelectionError,
} from "@/server/errors";
import {
  archiveClient,
  createClient,
  getClient,
  listClients,
  restoreClient,
  updateClient,
} from "@/server/services/clients";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let orgAName: string;
let orgBName: string;
let ownerAId: string;
let memberAId: string;
let adminAId: string;
let ownerBId: string;
let multiUserId: string;
let multiUserName: string;
let multiUserEmail: string;
let contextOwnerA: TenantContext;
let contextMemberA: TenantContext;
let contextAdminA: TenantContext;
let contextOwnerB: TenantContext;

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner A", email: email("clients-owner-a") },
    select: { id: true },
  });
  const memberA = await prismaBase.user.create({
    data: { name: "Member A", email: email("clients-member-a") },
    select: { id: true },
  });
  const adminA = await prismaBase.user.create({
    data: { name: "Admin A", email: email("clients-admin-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner B", email: email("clients-owner-b") },
    select: { id: true },
  });
  const multiUser = await prismaBase.user.create({
    data: { name: "Multi User", email: email("clients-multi") },
    select: { id: true, name: true, email: true },
  });

  const orgA = await prismaBase.organization.create({
    data: { name: `Clientes Org A ${suffix}` },
    select: { id: true, name: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Clientes Org B ${suffix}` },
    select: { id: true, name: true },
  });

  await prismaBase.membership.createMany({
    data: [
      {
        userId: ownerA.id,
        organizationId: orgA.id,
        role: "OWNER",
      },
      {
        userId: memberA.id,
        organizationId: orgA.id,
        role: "MEMBER",
      },
      {
        userId: adminA.id,
        organizationId: orgA.id,
        role: "ADMIN",
      },
      {
        userId: ownerB.id,
        organizationId: orgB.id,
        role: "OWNER",
      },
      {
        userId: multiUser.id,
        organizationId: orgA.id,
        role: "MEMBER",
      },
      {
        userId: multiUser.id,
        organizationId: orgB.id,
        role: "ADMIN",
      },
    ],
  });

  orgAId = orgA.id;
  orgBId = orgB.id;
  orgAName = orgA.name;
  orgBName = orgB.name;
  ownerAId = ownerA.id;
  memberAId = memberA.id;
  adminAId = adminA.id;
  ownerBId = ownerB.id;
  multiUserId = multiUser.id;
  multiUserName = multiUser.name;
  multiUserEmail = multiUser.email;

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
  await prismaBase.client.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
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
    where: {
      id: {
        in: [ownerAId, memberAId, adminAId, ownerBId, multiUserId],
      },
    },
  });
  await prismaBase.$disconnect();
});

describe("CRM — clientes com Postgres real", () => {
  it("cria, busca, edita e lista clientes normalizando os dados", async () => {
    await runWithTenant(contextOwnerA, async () => {
      const created = await createClient({
        personType: "FISICA",
        name: "  Maria Silva  ",
        email: "  Maria@Exemplo.COM ",
        phone: "+55 (11) 91234-5678",
        document: "529.982.247-25",
        notes: "  Cliente VIP  ",
      });

      expect(created.organizationId).toBe(orgAId);
      expect(created.personType).toBe("FISICA");
      expect(created.name).toBe("Maria Silva");
      expect(created.email).toBe("maria@exemplo.com");
      expect(created.phone).toBe("11912345678");
      expect(created.document).toBe("52998224725");
      expect(created.notes).toBe("Cliente VIP");
      expect(created.archivedAt).toBeNull();

      const fetched = await getClient(created.id);
      expect(fetched.id).toBe(created.id);
      expect(fetched.name).toBe("Maria Silva");

      const updated = await updateClient(created.id, {
        personType: "JURIDICA",
        name: "  Maria Silva Ltda  ",
        email: "",
        phone: "(11) 3456-7890",
        document: "11.222.333/0001-81",
        notes: "",
      });

      expect(updated.personType).toBe("JURIDICA");
      expect(updated.name).toBe("Maria Silva Ltda");
      expect(updated.email).toBeNull();
      expect(updated.phone).toBe("1134567890");
      expect(updated.document).toBe("11222333000181");
      expect(updated.notes).toBeNull();

      const listed = await listClients({});
      expect(listed.total).toBe(1);
      expect(listed.items.map((client) => client.id)).toEqual([created.id]);
    });
  });

  it("permite documento opcional nulo em vários clientes e impede documento duplicado na mesma organização", async () => {
    await runWithTenant(contextOwnerA, async () => {
      await createClient({
        personType: "FISICA",
        name: "Sem Documento 1",
      });
      await createClient({
        personType: "FISICA",
        name: "Sem Documento 2",
      });

      const first = await createClient({
        personType: "FISICA",
        name: "Ana Documento",
        document: "529.982.247-25",
      });

      await expect(
        createClient({
          personType: "FISICA",
          name: "Outra Ana",
          document: "52998224725",
        }),
      ).rejects.toBeInstanceOf(ClientDocumentInUseError);

      const second = await createClient({
        personType: "FISICA",
        name: "Bruno Documento",
        document: "111.444.777-35",
      });

      await expect(
        updateClient(second.id, {
          personType: "FISICA",
          name: "Bruno Documento",
          document: "529.982.247-25",
        }),
      ).rejects.toBeInstanceOf(ClientDocumentInUseError);

      const unchanged = await getClient(second.id);
      expect(unchanged.document).toBe("11144477735");
      expect(first.organizationId).toBe(orgAId);
    });

    await runWithTenant(contextOwnerB, async () => {
      const fromB = await createClient({
        personType: "FISICA",
        name: "Ana Documento B",
        document: "529.982.247-25",
      });

      expect(fromB.organizationId).toBe(orgBId);
    });
  });

  it("isola clientes entre organizações sem revelar sua existência", async () => {
    let clientAId = "";
    let clientBId = "";

    await runWithTenant(contextOwnerA, async () => {
      const clientA = await createClient({
        personType: "FISICA",
        name: "Cliente exclusivo A",
      });
      clientAId = clientA.id;
    });

    await runWithTenant(contextOwnerB, async () => {
      const clientB = await createClient({
        personType: "JURIDICA",
        name: "Cliente exclusivo B",
        document: "11.222.333/0001-81",
      });
      clientBId = clientB.id;
    });

    await runWithTenant(contextOwnerA, async () => {
      await expect(getClient(clientBId)).rejects.toBeInstanceOf(
        ClientNotFoundError,
      );
      await expect(
        updateClient(clientBId, {
          personType: "FISICA",
          name: "Tentativa de alteração",
        }),
      ).rejects.toBeInstanceOf(ClientNotFoundError);
      await expect(archiveClient(clientBId)).rejects.toBeInstanceOf(
        ClientNotFoundError,
      );

      const listed = await listClients({});
      expect(listed.items.map((client) => client.id)).toEqual([clientAId]);
    });

    const fromB = await prismaBase.client.findUnique({
      where: { id: clientBId },
    });
    expect(fromB?.name).toBe("Cliente exclusivo B");
    expect(fromB?.archivedAt).toBeNull();
    expect(fromB?.organizationId).toBe(orgBId);
  });

  it("permite que MEMBER crie/edite/lista, mas só OWNER/ADMIN arquivam e restauram", async () => {
    let clientId = "";

    await runWithTenant(contextMemberA, async () => {
      const created = await createClient({
        personType: "FISICA",
        name: "Cliente do Member",
        email: "member@exemplo.com",
      });
      clientId = created.id;

      const updated = await updateClient(clientId, {
        personType: "FISICA",
        name: "Cliente do Member Editado",
        email: "member@exemplo.com",
      });
      expect(updated.name).toBe("Cliente do Member Editado");

      const listed = await listClients({});
      expect(listed.items.map((client) => client.id)).toEqual([clientId]);

      await expect(archiveClient(clientId)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(restoreClient(clientId)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    const stillActive = await prismaBase.client.findUnique({
      where: { id: clientId },
    });
    expect(stillActive?.archivedAt).toBeNull();

    await runWithTenant(contextOwnerA, async () => {
      const archived = await archiveClient(clientId);
      expect(archived.archivedAt).toBeInstanceOf(Date);

      const activeList = await listClients({ status: "active" });
      expect(activeList.items).toEqual([]);

      const archivedList = await listClients({ status: "archived" });
      expect(archivedList.items.map((client) => client.id)).toEqual([clientId]);
    });

    await runWithTenant(contextMemberA, async () => {
      await expect(restoreClient(clientId)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    const stillArchived = await prismaBase.client.findUnique({
      where: { id: clientId },
    });
    expect(stillArchived?.archivedAt).toBeInstanceOf(Date);

    await runWithTenant(contextAdminA, async () => {
      const restored = await restoreClient(clientId);
      expect(restored.archivedAt).toBeNull();

      const archivedAgain = await archiveClient(clientId);
      expect(archivedAgain.archivedAt).toBeInstanceOf(Date);
    });
  });

  it("lista com busca por nome/documento, filtro de status e paginação", async () => {
    await runWithTenant(contextOwnerA, async () => {
      await createClient({
        personType: "FISICA",
        name: "Ana Paula",
        document: "529.982.247-25",
      });
      await createClient({ personType: "FISICA", name: "Bruno Costa" });
      await createClient({ personType: "FISICA", name: "Carla Dias" });
      const archived = await createClient({
        personType: "FISICA",
        name: "Daniel Arquivado",
      });
      await archiveClient(archived.id);

      const firstPage = await listClients({
        status: "active",
        page: 1,
        pageSize: 2,
      });
      expect(firstPage.total).toBe(3);
      expect(firstPage.totalPages).toBe(2);
      expect(firstPage.items.map((client) => client.name)).toEqual([
        "Ana Paula",
        "Bruno Costa",
      ]);

      const secondPage = await listClients({
        status: "active",
        page: 2,
        pageSize: 2,
      });
      expect(secondPage.items.map((client) => client.name)).toEqual([
        "Carla Dias",
      ]);

      const byName = await listClients({ search: "bru" });
      expect(byName.items.map((client) => client.name)).toEqual([
        "Bruno Costa",
      ]);

      const byDocument = await listClients({ search: "529.982.247-25" });
      expect(byDocument.items.map((client) => client.name)).toEqual([
        "Ana Paula",
      ]);

      const byDocumentDigits = await listClients({ search: "529" });
      expect(byDocumentDigits.items.map((client) => client.name)).toEqual([
        "Ana Paula",
      ]);

      const archivedList = await listClients({ status: "archived" });
      expect(archivedList.items.map((client) => client.name)).toEqual([
        "Daniel Arquivado",
      ]);

      const archivedSearch = await listClients({
        status: "archived",
        search: "ana",
      });
      expect(archivedSearch.items).toEqual([]);
    });
  });

  it("exige organização ativa válida no servidor para usuários multi-organização", async () => {
    const multiContext: AuthContext = {
      user: {
        id: multiUserId,
        name: multiUserName,
        email: multiUserEmail,
        image: null,
      },
      session: {
        id: "session-multi",
        expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      },
      organization: null,
      role: null,
      organizations: [
        { id: orgAId, name: orgAName, role: "MEMBER" },
        { id: orgBId, name: orgBName, role: "ADMIN" },
      ],
    };

    await expect(
      resolveActiveOrganization(multiContext),
    ).rejects.toBeInstanceOf(MissingOrganizationSelectionError);

    await expect(
      resolveActiveOrganization(multiContext, orgBId),
    ).resolves.toEqual({
      role: "ADMIN",
      organization: { id: orgBId, name: orgBName },
    });

    await expect(
      resolveActiveOrganization(multiContext, orgAId),
    ).resolves.toEqual({
      role: "MEMBER",
      organization: { id: orgAId, name: orgAName },
    });

    await expect(
      resolveActiveOrganization(multiContext, "organizacao-inexistente"),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const singleContext: AuthContext = {
      ...multiContext,
      organizations: [{ id: orgAId, name: orgAName, role: "OWNER" }],
    };

    await expect(
      resolveActiveOrganization(singleContext, orgBId),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
