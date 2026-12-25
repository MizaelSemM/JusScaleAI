import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prismaBase } from "@/lib/prisma";
import { hashCollectionToken } from "@/lib/collection-token";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import {
  CollectionLinkNotFoundError,
  FormNotPublishedError,
  MatterArchivedError,
  MatterNotFoundError,
} from "@/server/errors";
import {
  createCollectionLink,
  listCollectionLinksForMatter,
  listPublishedFormVersions,
  revokeCollectionLink,
} from "@/server/services/collection-links";
import { resolvePublicLink as resolvePublicLinkService } from "@/server/services/public-links";
import { createClient } from "@/server/services/clients";
import {
  archiveMatter,
  changeStatus,
  createMatter,
} from "@/server/services/matters";
import {
  archiveForm,
  createForm,
  publishForm,
  updateDraft,
} from "@/server/services/forms";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let ownerAId: string;
let memberAId: string;
let ownerBId: string;
let contextOwnerA: TenantContext;
let contextMemberA: TenantContext;
let contextOwnerB: TenantContext;

const DEFINITION = {
  fields: [
    {
      id: "nome",
      type: "TEXTO_CURTO",
      label: "Nome completo",
      helpText: "Como consta no documento",
      required: true,
      order: 0,
    },
    {
      id: "email",
      type: "EMAIL",
      label: "E-mail",
      helpText: null,
      required: false,
      order: 1,
    },
  ],
};

const ALLOWED_AUDIT_FIELDS = new Set([
  "matterId",
  "formVersionId",
  "expiresAt",
  "status",
]);

async function createPublishedForm() {
  const form = await createForm({
    name: `Coleta link ${suffix}`,
    definition: DEFINITION,
  });
  const published = await publishForm(form.id);
  return {
    formId: form.id,
    formVersionId: published.latestVersion?.id ?? "",
  };
}

async function createActiveMatter() {
  const client = await createClient({
    personType: "FISICA",
    name: `Cliente link ${suffix}`,
  });
  const matter = await createMatter({
    clientId: client.id,
    title: `Atendimento link ${suffix}`,
  });
  return { clientId: client.id, matterId: matter.id };
}

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner links A", email: email("links-owner-a") },
    select: { id: true },
  });
  const memberA = await prismaBase.user.create({
    data: { name: "Member links A", email: email("links-member-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner links B", email: email("links-owner-b") },
    select: { id: true },
  });

  const orgA = await prismaBase.organization.create({
    data: { name: `Links Org A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Links Org B ${suffix}` },
    select: { id: true },
  });

  await prismaBase.membership.createMany({
    data: [
      { userId: ownerA.id, organizationId: orgA.id, role: "OWNER" },
      { userId: memberA.id, organizationId: orgA.id, role: "MEMBER" },
      { userId: ownerB.id, organizationId: orgB.id, role: "OWNER" },
    ],
  });

  orgAId = orgA.id;
  orgBId = orgB.id;
  ownerAId = ownerA.id;
  memberAId = memberA.id;
  ownerBId = ownerB.id;
  contextOwnerA = { organizationId: orgAId, userId: ownerAId, role: "OWNER" };
  contextMemberA = {
    organizationId: orgAId,
    userId: memberAId,
    role: "MEMBER",
  };
  contextOwnerB = { organizationId: orgBId, userId: ownerBId, role: "OWNER" };
});

let currentTestIp = "198.51.100.200";
let testIpCounter = 200;

function resolvePublicLink(
  token: string | null | undefined,
  options: Parameters<typeof resolvePublicLinkService>[1] = {},
) {
  return resolvePublicLinkService(token, {
    ...options,
    ip: options?.ip ?? currentTestIp,
  });
}

beforeEach(() => {
  testIpCounter += 1;
  currentTestIp = `198.51.100.${testIpCounter}`;
});

afterAll(async () => {
  // collection_links, forms e audit_logs permanecem no banco local por design
  // (limpeza de usuários/organizações não é bloqueada por FK).
  await prismaBase.membership.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.organization.deleteMany({
    where: { id: { in: [orgAId, orgBId] } },
  });
  await prismaBase.user.deleteMany({
    where: { id: { in: [ownerAId, memberAId, ownerBId] } },
  });
  await prismaBase.$disconnect();
});

describe("Links públicos de coleta com Postgres real", () => {
  it("cria link, resolve com token válido e nunca persiste o token em claro", async () => {
    let token = "";
    let linkId = "";

    let published: Awaited<ReturnType<typeof createPublishedForm>>;
    await runWithTenant(contextOwnerA, async () => {
      published = await createPublishedForm();
    });

    await runWithTenant(contextMemberA, async () => {
      const { matterId } = await createActiveMatter();
      const { formVersionId } = published;

      const created = await createCollectionLink({
        matterId,
        formVersionId,
        expiresInDays: 7,
      });

      token = created.token;
      linkId = created.link.id;

      expect(created.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(created.link.status).toBe("ATIVO");
      expect(created.link.formVersion.version).toBe(1);

      const links = await listCollectionLinksForMatter(matterId);
      expect(links.map((link) => link.id)).toContain(linkId);
    });

    const stored = await prismaBase.collectionLink.findUniqueOrThrow({
      where: { id: linkId },
    });
    expect(stored.tokenHash).toBe(hashCollectionToken(token));
    expect(stored.tokenHash).not.toContain(token);
    expect(stored.createdByUserId).toBe(memberAId);
    expect(stored.organizationId).toBe(orgAId);
    expect(stored.accessCount).toBe(0);
    expect(stored.lastAccessedAt).toBeNull();

    const allRows = await prismaBase.collectionLink.findMany();
    const serialized = JSON.stringify(allRows);
    expect(serialized).not.toContain(token);

    const view = await resolvePublicLink(token);
    expect(view).toMatchObject({
      formName: `Coleta link ${suffix}`,
      definition: DEFINITION,
    });
    expect(view?.title).toBe("Formulário de coleta de dados");
    expect(view?.organizationName).toBe(`Links Org A ${suffix}`);
    expect(JSON.stringify(view)).not.toContain(`Cliente link ${suffix}`);
    expect(JSON.stringify(view)).not.toContain("matterId");
    expect(JSON.stringify(view)).not.toContain("formVersionId");

    const afterAccess = await prismaBase.collectionLink.findUniqueOrThrow({
      where: { id: linkId },
    });
    expect(afterAccess.accessCount).toBe(1);
    expect(afterAccess.lastAccessedAt).toBeInstanceOf(Date);
  });

  it("retorna o mesmo resultado nulo para token inexistente, expirado e revogado", async () => {
    let validToken = "";

    await runWithTenant(contextOwnerA, async () => {
      const { matterId } = await createActiveMatter();
      const { formVersionId } = await createPublishedForm();

      const valid = await createCollectionLink({
        matterId,
        formVersionId,
      });
      validToken = valid.token;

      const revoked = await createCollectionLink({
        matterId,
        formVersionId,
      });
      await revokeCollectionLink({ linkId: revoked.link.id });
      expect(await resolvePublicLink(revoked.token)).toBeNull();

      const expired = await createCollectionLink({
        matterId,
        formVersionId,
        expiresInDays: 1,
      });
      await prismaBase.collectionLink.update({
        where: { id: expired.link.id },
        data: {
          expiresAt: new Date("2020-01-01T00:00:00.000Z"),
        },
      });
      expect(await resolvePublicLink(expired.token)).toBeNull();
    });

    const results = await Promise.all([
      resolvePublicLink("token-inexistente"),
      resolvePublicLink(undefined),
      resolvePublicLink(""),
    ]);
    expect(results).toEqual([null, null, null]);
    expect(await resolvePublicLink(validToken)).not.toBeNull();
  });

  it("invalida o link quando atendimento é concluído/arquivado ou cliente é arquivado", async () => {
    const scenarios = [
      { kind: "concluido" as const },
      { kind: "arquivado" as const },
      { kind: "cliente-arquivado" as const },
    ];

    for (const scenario of scenarios) {
      let token = "";

      await runWithTenant(contextOwnerA, async () => {
        const { matterId, clientId } = await createActiveMatter();
        const { formVersionId } = await createPublishedForm();
        const created = await createCollectionLink({
          matterId,
          formVersionId,
        });
        token = created.token;

        if (scenario.kind === "concluido") {
          await changeStatus(matterId, "EM_ANDAMENTO");
          await changeStatus(matterId, "CONCLUIDO");
        } else if (scenario.kind === "arquivado") {
          await archiveMatter(matterId);
        } else {
          const client = await prismaBase.client.findUniqueOrThrow({
            where: { id: clientId },
          });
          await prismaBase.client.update({
            where: { id: clientId },
            data: { archivedAt: new Date() },
          });
          expect(client.archivedAt).toBeNull();
        }
      });

      expect(await resolvePublicLink(token)).toBeNull();
    }
  });

  it("isola organizações, bloqueia gestão cross-tenant e rejeita FKs compostas", async () => {
    let tokenA = "";
    let linkAId = "";
    let matterAId = "";
    let versionAId = "";
    let matterBId = "";
    let versionBId = "";

    await runWithTenant(contextOwnerA, async () => {
      const { matterId } = await createActiveMatter();
      const { formVersionId } = await createPublishedForm();
      const created = await createCollectionLink({ matterId, formVersionId });
      tokenA = created.token;
      linkAId = created.link.id;
      matterAId = matterId;
      versionAId = formVersionId;
    });

    await runWithTenant(contextOwnerB, async () => {
      const { matterId } = await createActiveMatter();
      const { formVersionId } = await createPublishedForm();
      matterBId = matterId;
      versionBId = formVersionId;

      // Link da org A é público por token, mas a org B não lista, cria nem
      // revoga recursos da org A.
      expect(await resolvePublicLink(tokenA)).not.toBeNull();
      const links = await listCollectionLinksForMatter(matterId);
      expect(links).toHaveLength(0);

      await expect(
        listCollectionLinksForMatter(matterAId),
      ).rejects.toBeInstanceOf(MatterNotFoundError);
      await expect(
        revokeCollectionLink({ linkId: linkAId }),
      ).rejects.toBeInstanceOf(CollectionLinkNotFoundError);
      await expect(
        createCollectionLink({
          matterId: matterAId,
          formVersionId: versionAId,
        }),
      ).rejects.toBeInstanceOf(MatterNotFoundError);
      await expect(
        createCollectionLink({
          matterId: matterBId,
          formVersionId: versionAId,
        }),
      ).rejects.toBeInstanceOf(FormNotPublishedError);
    });

    const viewA = await resolvePublicLink(tokenA);
    expect(viewA?.organizationName).toBe(`Links Org A ${suffix}`);
    expect(
      await prismaBase.collectionLink.findUniqueOrThrow({
        where: { id: linkAId },
        select: { status: true, revokedAt: true },
      }),
    ).toEqual({ status: "ATIVO", revokedAt: null });

    // Cada FK composta (atendimento e versão do formulário) precisa pertencer
    // à mesma organização, mesmo com a outra ponta válida.
    await expect(
      prismaBase.collectionLink.create({
        data: {
          organizationId: orgAId,
          matterId: matterAId,
          formVersionId: versionBId,
          tokenHash: `cross-1-${suffix}`,
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
          createdByUserId: ownerAId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      prismaBase.collectionLink.create({
        data: {
          organizationId: orgAId,
          matterId: matterBId,
          formVersionId: versionAId,
          tokenHash: `cross-2-${suffix}`,
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
          createdByUserId: ownerAId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      prismaBase.collectionLink.create({
        data: {
          organizationId: orgBId,
          matterId: matterAId,
          formVersionId: versionAId,
          tokenHash: `cross-3-${suffix}`,
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
          createdByUserId: ownerBId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      prismaBase.collectionLink.create({
        data: {
          organizationId: orgAId,
          matterId: matterBId,
          formVersionId: versionBId,
          tokenHash: `cross-4-${suffix}`,
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
          createdByUserId: ownerAId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      prismaBase.collectionLink.create({
        data: {
          organizationId: orgBId,
          matterId: matterBId,
          formVersionId: versionBId,
          tokenHash: `cross-5-${suffix}`,
          expiresAt: new Date("2099-01-01T00:00:00.000Z"),
          createdByUserId: ownerBId,
        },
      }),
    ).resolves.toMatchObject({
      organizationId: orgBId,
      matterId: matterBId,
      formVersionId: versionBId,
    });
  });

  it("mantém a última versão publicada disponível após editar e bloqueia só ao arquivar", async () => {
    const formName = `Coleta editada ${suffix}`;
    const editedDefinition = {
      fields: [
        {
          id: "nome",
          type: "TEXTO_CURTO",
          label: "Nome completo atualizado",
          helpText: null,
          required: true,
          order: 0,
        },
      ],
    };
    let formId = "";
    let version1Id = "";
    let version2Id = "";
    let matterId = "";
    let tokenExisting = "";
    let tokenNew = "";

    await runWithTenant(contextOwnerA, async () => {
      const active = await createActiveMatter();
      matterId = active.matterId;

      const form = await createForm({
        name: formName,
        definition: DEFINITION,
      });
      formId = form.id;

      const published = await publishForm(form.id);
      version1Id = published.latestVersion?.id ?? "";

      const existing = await createCollectionLink({
        matterId,
        formVersionId: version1Id,
      });
      tokenExisting = existing.token;
    });

    expect(await resolvePublicLink(tokenExisting)).not.toBeNull();

    await runWithTenant(contextOwnerA, async () => {
      const edited = await updateDraft(formId, {
        name: formName,
        description: "Alterações ainda não publicadas",
        area: "Cível",
        definition: editedDefinition,
      });

      expect(edited.status).toBe("RASCUNHO");
      expect(edited.currentVersion).toBe(1);

      const options = await listPublishedFormVersions();
      expect(options).toContainEqual({
        id: version1Id,
        name: `${formName} · v1`,
      });

      const newLink = await createCollectionLink({
        matterId,
        formVersionId: version1Id,
      });
      tokenNew = newLink.token;
    });

    // A v1 publicada continua servindo tanto o link antigo quanto o novo,
    // sem usar o rascunho editado.
    expect((await resolvePublicLink(tokenExisting))?.definition).toEqual(
      DEFINITION,
    );
    expect((await resolvePublicLink(tokenNew))?.definition).toEqual(DEFINITION);

    await runWithTenant(contextOwnerA, async () => {
      const publishedV2 = await publishForm(formId);
      version2Id = publishedV2.latestVersion?.id ?? "";

      expect(publishedV2.status).toBe("PUBLICADO");
      expect(publishedV2.currentVersion).toBe(2);

      const options = await listPublishedFormVersions();
      expect(options).toContainEqual({
        id: version2Id,
        name: `${formName} · v2`,
      });
      expect(options).not.toContainEqual({
        id: version1Id,
        name: `${formName} · v1`,
      });
    });

    expect(await resolvePublicLink(tokenExisting)).not.toBeNull();

    await runWithTenant(contextOwnerA, async () => {
      await archiveForm(formId);

      const options = await listPublishedFormVersions();
      expect(options).not.toContainEqual({
        id: version2Id,
        name: `${formName} · v2`,
      });

      await expect(
        createCollectionLink({
          matterId,
          formVersionId: version2Id,
        }),
      ).rejects.toBeInstanceOf(FormNotPublishedError);
    });

    expect(await resolvePublicLink(tokenExisting)).toBeNull();
  });

  it("arquivar bloqueia links e opções mesmo com alterações não publicadas", async () => {
    const formName = `Coleta arquivada com rascunho ${suffix}`;
    let formId = "";
    let versionId = "";
    let matterId = "";
    let token = "";

    await runWithTenant(contextOwnerA, async () => {
      const active = await createActiveMatter();
      matterId = active.matterId;

      const form = await createForm({
        name: formName,
        definition: DEFINITION,
      });
      formId = form.id;

      const published = await publishForm(form.id);
      versionId = published.latestVersion?.id ?? "";

      const link = await createCollectionLink({
        matterId,
        formVersionId: versionId,
      });
      token = link.token;
    });

    expect(await resolvePublicLink(token)).not.toBeNull();

    await runWithTenant(contextOwnerA, async () => {
      const edited = await updateDraft(formId, {
        name: formName,
        description: "Alterações ainda não publicadas",
        area: "Cível",
        definition: DEFINITION,
      });
      expect(edited.status).toBe("RASCUNHO");
      expect(edited.currentVersion).toBe(1);

      await archiveForm(formId);
    });

    await runWithTenant(contextOwnerA, async () => {
      const options = await listPublishedFormVersions();
      expect(options).not.toContainEqual({
        id: versionId,
        name: `${formName} · v1`,
      });

      await expect(
        createCollectionLink({
          matterId,
          formVersionId: versionId,
        }),
      ).rejects.toBeInstanceOf(FormNotPublishedError);
    });

    expect(await resolvePublicLink(token)).toBeNull();
  });

  it("MEMBER cria e revoga links; exige atendimento ativo e formulário publicado", async () => {
    let published: Awaited<ReturnType<typeof createPublishedForm>>;
    await runWithTenant(contextOwnerA, async () => {
      published = await createPublishedForm();
    });

    await runWithTenant(contextMemberA, async () => {
      const { matterId, clientId } = await createActiveMatter();
      const draft = await createForm({
        name: `Rascunho link ${suffix}`,
        definition: DEFINITION,
      });

      await expect(
        createCollectionLink({ matterId, formVersionId: draft.id }),
      ).rejects.toThrow();

      const { formVersionId } = published;
      const created = await createCollectionLink({ matterId, formVersionId });
      expect(created.link.status).toBe("ATIVO");

      const revoked = await revokeCollectionLink({ linkId: created.link.id });
      expect(revoked.status).toBe("REVOGADO");
      expect(await resolvePublicLink(created.token)).toBeNull();

      const archivedMatter = await prismaBase.matter.findUniqueOrThrow({
        where: { id: matterId },
      });
      await prismaBase.matter.update({
        where: { id: matterId },
        data: { status: "ARQUIVADO" },
      });
      expect(archivedMatter.status).not.toBe("ARQUIVADO");

      await expect(
        createCollectionLink({ matterId, formVersionId }),
      ).rejects.toBeInstanceOf(MatterArchivedError);

      const client = await prismaBase.client.findUniqueOrThrow({
        where: { id: clientId },
      });
      await prismaBase.client.update({
        where: { id: clientId },
        data: { archivedAt: new Date() },
      });
      expect(client.archivedAt).toBeNull();

      const fresh = await createActiveMatter();
      await expect(
        createCollectionLink({
          matterId: fresh.matterId,
          formVersionId,
        }),
      ).resolves.toMatchObject({ link: { status: "ATIVO" } });
    });

    const logs = await prismaBase.auditLog.findMany({
      where: { entityType: "collection_link", entityId: { startsWith: "cl" } },
    });
    const serialized = JSON.stringify(logs);
    for (const log of logs) {
      expect(log.organizationId).toBe(orgAId);
      expect(
        log.changedFields.every((field) => ALLOWED_AUDIT_FIELDS.has(field)),
      ).toBe(true);
      expect(log.metadata).toBeNull();
    }
    expect(serialized).not.toContain("token");
    expect(serialized).not.toContain("hash");
    expect(serialized).not.toContain(`Cliente link ${suffix}`);
  });
});
