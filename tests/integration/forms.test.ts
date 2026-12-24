import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prismaBase } from "@/lib/prisma";
import { runWithTenant, type TenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  ForbiddenError,
  FormArchivedError,
  FormNotFoundError,
  FormWithoutFieldsError,
} from "@/server/errors";
import {
  archiveForm,
  createForm,
  duplicateForm,
  getForm,
  listForms,
  listFormVersions,
  publishForm,
  updateDraft,
} from "@/server/services/forms";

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

const V1_DEFINITION = {
  fields: [
    {
      id: "nome-completo",
      type: "TEXTO_CURTO",
      label: "Nome completo",
      helpText: "Como consta no documento",
      required: true,
      order: 0,
    },
    {
      id: "area-atuacao",
      type: "SELECAO_UNICA",
      label: "Área de atuação",
      helpText: null,
      required: true,
      order: 1,
      options: [
        { id: "previdenciario", label: "Previdenciário" },
        { id: "trabalhista", label: "Trabalhista" },
      ],
    },
  ],
};

const V2_DEFINITION = {
  fields: [
    ...V1_DEFINITION.fields,
    {
      id: "observacoes",
      type: "TEXTO_LONGO",
      label: "Observações adicionais",
      helpText: null,
      required: false,
      order: 2,
    },
  ],
};

const ALLOWED_AUDIT_FIELDS = new Set(["name", "description", "area", "status"]);

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner Formulários A", email: email("forms-owner-a") },
    select: { id: true },
  });
  const adminA = await prismaBase.user.create({
    data: { name: "Admin Formulários A", email: email("forms-admin-a") },
    select: { id: true },
  });
  const memberA = await prismaBase.user.create({
    data: { name: "Member Formulários A", email: email("forms-member-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner Formulários B", email: email("forms-owner-b") },
    select: { id: true },
  });

  const orgA = await prismaBase.organization.create({
    data: { name: `Formulários Org A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Formulários Org B ${suffix}` },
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
  // form_versions é imutável por trigger e forms publicados são referenciados
  // por ela; assim como audit_logs, os formulários de teste permanecem no
  // Postgres local. Removemos apenas usuários/organizações/memberships.
  await prismaBase.membership.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.organization.deleteMany({
    where: { id: { in: [orgAId, orgBId] } },
  });
  await prismaBase.user.deleteMany({
    where: { id: { in: [ownerAId, adminAId, memberAId, ownerBId] } },
  });
  await prismaBase.$disconnect();
});

describe("Formulários (Form/FormVersion) com Postgres real", () => {
  it("cria/edita rascunho, publica versões imutáveis, edita publicado como novo rascunho e arquiva", async () => {
    const uniqueName = `Coleta previdenciária ${suffix}`;
    let formId = "";
    let version1Id = "";

    await runWithTenant(contextMemberA, async () => {
      const created = await createForm({
        name: `  ${uniqueName}  `,
        description: "  Documentos iniciais  ",
        area: "Previdenciário",
        definition: V1_DEFINITION,
      });

      formId = created.id;
      expect(created.status).toBe("RASCUNHO");
      expect(created.currentVersion).toBe(0);
      expect(created.name).toBe(uniqueName);
      expect(created.description).toBe("Documentos iniciais");

      const updated = await updateDraft(created.id, {
        name: uniqueName,
        description: "Documentos iniciais revisados",
        area: "Previdenciário",
        definition: V1_DEFINITION,
      });

      expect(updated.status).toBe("RASCUNHO");
      expect(updated.currentVersion).toBe(0);
      expect(updated.description).toBe("Documentos iniciais revisados");

      const withoutFields = await createForm({
        name: `Sem campos ${suffix}`,
      });
      await expect(publishForm(withoutFields.id)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    await runWithTenant(contextOwnerA, async () => {
      const withoutFields = await createForm({
        name: `Sem campos publicável ${suffix}`,
      });
      await expect(publishForm(withoutFields.id)).rejects.toBeInstanceOf(
        FormWithoutFieldsError,
      );

      const published = await publishForm(formId);
      version1Id = published.latestVersion?.id ?? "";

      expect(published.status).toBe("PUBLICADO");
      expect(published.currentVersion).toBe(1);
      expect(published.latestVersion).toMatchObject({
        formId,
        version: 1,
        publishedByUserId: ownerAId,
        definition: V1_DEFINITION,
      });

      const versions = await listFormVersions(formId);
      expect(versions).toHaveLength(1);
      expect(versions[0]?.id).toBe(version1Id);
    });

    await expect(
      prismaBase.formVersion.update({
        where: { id: version1Id },
        data: { definition: V2_DEFINITION },
      }),
    ).rejects.toThrow(/form_versions é imutável/);

    await expect(
      prismaBase.formVersion.delete({ where: { id: version1Id } }),
    ).rejects.toThrow(/form_versions é imutável/);

    const preservedVersion = await prismaBase.formVersion.findUniqueOrThrow({
      where: { id: version1Id },
    });
    expect(preservedVersion.definition).toEqual(V1_DEFINITION);

    await runWithTenant(contextMemberA, async () => {
      const draftAgain = await updateDraft(formId, {
        name: uniqueName,
        description: "Documentos iniciais revisados",
        area: "Previdenciário",
        definition: V2_DEFINITION,
      });

      expect(draftAgain.status).toBe("RASCUNHO");
      expect(draftAgain.currentVersion).toBe(1);

      const versionsAfterDraft = await listFormVersions(formId);
      expect(versionsAfterDraft).toHaveLength(1);
      expect(versionsAfterDraft[0]?.definition).toEqual(V1_DEFINITION);
    });

    await runWithTenant(contextAdminA, async () => {
      const publishedAgain = await publishForm(formId);

      expect(publishedAgain.status).toBe("PUBLICADO");
      expect(publishedAgain.currentVersion).toBe(2);
      expect(publishedAgain.latestVersion).toMatchObject({
        version: 2,
        publishedByUserId: adminAId,
        definition: V2_DEFINITION,
      });
    });

    const versions = await prismaBase.formVersion.findMany({
      where: { formId },
      orderBy: { version: "asc" },
    });
    expect(versions.map((version) => version.version)).toEqual([1, 2]);
    expect(versions[0]?.definition).toEqual(V1_DEFINITION);
    expect(versions[1]?.definition).toEqual(V2_DEFINITION);

    await runWithTenant(contextOwnerA, async () => {
      const archived = await archiveForm(formId);
      expect(archived.status).toBe("ARQUIVADO");
      expect(archived.archivedAt).toBeInstanceOf(Date);

      await expect(
        updateDraft(formId, {
          name: uniqueName,
          description: "",
          area: "",
          definition: V2_DEFINITION,
        }),
      ).rejects.toBeInstanceOf(FormArchivedError);

      await expect(publishForm(formId)).rejects.toBeInstanceOf(
        FormArchivedError,
      );

      const archivedAgain = await archiveForm(formId);
      expect(archivedAgain.archivedAt?.getTime()).toBe(
        archived.archivedAt?.getTime(),
      );

      const detail = await getForm(formId);
      expect(detail.status).toBe("ARQUIVADO");
      expect(detail.latestVersion?.version).toBe(2);
    });

    const auditLogs = await prismaBase.auditLog.findMany({
      where: { entityId: formId, entityType: "form" },
      orderBy: { createdAt: "asc" },
    });

    expect(auditLogs.map((log) => log.action).sort()).toEqual(
      [
        "form.created",
        "form.updated",
        "form.published",
        "form.updated",
        "form.published",
        "form.archived",
      ].sort(),
    );

    for (const log of auditLogs) {
      expect(log.organizationId).toBe(orgAId);
      expect(log.metadata).toBeNull();
      expect(
        log.changedFields.every((field) => ALLOWED_AUDIT_FIELDS.has(field)),
      ).toBe(true);
    }

    expect(
      auditLogs.find((log) => log.action === "form.created")?.actorUserId,
    ).toBe(memberAId);
    expect(
      auditLogs
        .filter((log) => log.action === "form.published")
        .map((log) => log.actorUserId)
        .sort(),
    ).toEqual([adminAId, ownerAId].sort());
    expect(
      auditLogs.find((log) => log.action === "form.archived")?.changedFields,
    ).toEqual(["status"]);

    const serializedAudit = JSON.stringify(auditLogs);
    expect(serializedAudit).not.toContain("Nome completo");
    expect(serializedAudit).not.toContain("Área de atuação");
    expect(serializedAudit).not.toContain("Observações adicionais");
    expect(serializedAudit).not.toContain("Documentos iniciais revisados");
    expect(serializedAudit).not.toContain("draftDefinition");
  });

  it("lista com filtros, busca e paginação, e duplica sempre como rascunho", async () => {
    let firstId = "";
    let secondId = "";

    await runWithTenant(contextOwnerB, async () => {
      const first = await createForm({
        name: `Busca específica alfa ${suffix}`,
        description: "Primeiro formulário da listagem",
        area: "Trabalhista",
        definition: V1_DEFINITION,
      });
      const second = await createForm({
        name: `Busca específica beta ${suffix}`,
        description: "Segundo formulário da listagem",
        area: "Cível",
        definition: V1_DEFINITION,
      });

      firstId = first.id;
      secondId = second.id;

      await publishForm(first.id);

      const byStatus = await listForms({
        status: "PUBLICADO",
        search: suffix,
      });
      expect(byStatus.items.map((item) => item.id)).toEqual([first.id]);
      expect(byStatus.total).toBe(1);

      const byDraft = await listForms({
        status: "RASCUNHO",
        search: suffix,
      });
      expect(byDraft.items.map((item) => item.id)).toEqual([second.id]);

      const byArea = await listForms({ search: "Cível" });
      expect(byArea.items.map((item) => item.id)).toEqual([second.id]);

      const paginated = await listForms({
        search: suffix,
        page: 2,
        pageSize: 1,
      });
      expect(paginated.total).toBe(2);
      expect(paginated.totalPages).toBe(2);
      expect(paginated.page).toBe(2);
      expect(paginated.items).toHaveLength(1);

      const duplicated = await duplicateForm(first.id);
      expect(duplicated.id).not.toBe(first.id);
      expect(duplicated.name).toBe(`Busca específica alfa ${suffix} (cópia)`);
      expect(duplicated.status).toBe("RASCUNHO");
      expect(duplicated.currentVersion).toBe(0);
      expect(duplicated.draftDefinition).toEqual(V1_DEFINITION);

      const createdDuplicated = await getForm(duplicated.id);
      expect(createdDuplicated.latestVersion).toBeNull();

      const versions = await listFormVersions(duplicated.id);
      expect(versions).toEqual([]);
    });

    expect(firstId).not.toBe(secondId);
  });

  it("MEMBER cria, edita e duplica rascunhos, mas não publica nem arquiva", async () => {
    let formId = "";

    await runWithTenant(contextMemberA, async () => {
      const created = await createForm({
        name: `Rascunho do membro ${suffix}`,
        description: "",
        area: "",
        definition: V1_DEFINITION,
      });
      formId = created.id;

      const updated = await updateDraft(created.id, {
        name: `Rascunho do membro ${suffix}`,
        description: "Editado pelo membro",
        area: "Previdenciário",
        definition: V1_DEFINITION,
      });
      expect(updated.description).toBe("Editado pelo membro");

      const duplicated = await duplicateForm(created.id);
      expect(duplicated.status).toBe("RASCUNHO");

      await expect(publishForm(created.id)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      await expect(archiveForm(created.id)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    });

    await runWithTenant(contextOwnerA, async () => {
      const stillDraft = await getForm(formId);
      expect(stillDraft.status).toBe("RASCUNHO");
      expect(stillDraft.currentVersion).toBe(0);
      expect(stillDraft.latestVersion).toBeNull();
    });

    const createdAudit = await prismaBase.auditLog.findFirst({
      where: {
        entityType: "form",
        entityId: formId,
        action: "form.created",
      },
    });
    expect(createdAudit?.actorUserId).toBe(memberAId);
    expect(createdAudit?.organizationId).toBe(orgAId);
  });

  it("isola organizações e rejeita vínculo cross-tenant de FormVersion pela FK composta", async () => {
    let formAId = "";
    let formBId = "";

    await runWithTenant(contextOwnerA, async () => {
      const formA = await createForm({
        name: `Formulário isolado A ${suffix}`,
        definition: V1_DEFINITION,
      });
      formAId = formA.id;
    });

    await runWithTenant(contextOwnerB, async () => {
      const formB = await createForm({
        name: `Formulário isolado B ${suffix}`,
        definition: V1_DEFINITION,
      });
      formBId = formB.id;

      await expect(getForm(formAId)).rejects.toBeInstanceOf(FormNotFoundError);
      await expect(
        updateDraft(formAId, {
          name: "Tentativa cross-org",
          definition: V1_DEFINITION,
        }),
      ).rejects.toBeInstanceOf(FormNotFoundError);

      const listed = await listForms({ search: "Formulário isolado A" });
      expect(listed.total).toBe(0);
      const listB = await listForms({ search: "Formulário isolado B" });
      expect(listB.items.map((item) => item.id)).toEqual([formBId]);

      const tenantRead = await tenantDb().form.findFirst({
        where: { id: formAId },
      });
      expect(tenantRead).toBeNull();
    });

    await expect(
      prismaBase.formVersion.create({
        data: {
          organizationId: orgAId,
          formId: formBId,
          version: 1,
          definition: V1_DEFINITION,
          publishedByUserId: ownerAId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    await expect(
      prismaBase.formVersion.create({
        data: {
          organizationId: orgBId,
          formId: formAId,
          version: 1,
          definition: V1_DEFINITION,
          publishedByUserId: ownerBId,
        },
      }),
    ).rejects.toMatchObject({ code: "P2003" });

    expect(
      await prismaBase.formVersion.count({
        where: { formId: { in: [formAId, formBId] } },
      }),
    ).toBe(0);
  });
});
