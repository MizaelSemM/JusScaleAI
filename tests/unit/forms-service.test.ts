import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ForbiddenError,
  FormAlreadyPublishedError,
  FormArchivedError,
  FormNotFoundError,
  FormWithoutFieldsError,
  InvalidFormDefinitionError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  tenantDb: vi.fn(),
  requireAuthenticatedTenantContext: vi.fn(),
}));

vi.mock("@/lib/tenant-prisma", () => ({
  tenantDb: mocks.tenantDb,
}));

vi.mock("@/lib/tenant-context", () => ({
  requireAuthenticatedTenantContext: mocks.requireAuthenticatedTenantContext,
}));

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

const now = new Date("2026-12-20T12:00:00.000Z");

const validDefinition = {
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
      id: "area",
      type: "SELECAO_UNICA",
      label: "Área",
      helpText: null,
      required: false,
      order: 1,
      options: [
        { id: "previdenciario", label: "Previdenciário" },
        { id: "trabalhista", label: "Trabalhista" },
      ],
    },
  ],
};

const formRecord = {
  id: "form-1",
  organizationId: "org-1",
  name: "Coleta previdenciária",
  description: "Documentos iniciais",
  area: "Previdenciário",
  status: "RASCUNHO" as const,
  currentVersion: 0,
  draftDefinition: validDefinition,
  archivedAt: null,
  createdAt: now,
  updatedAt: now,
};

const versionRecord = {
  id: "version-1",
  organizationId: "org-1",
  formId: "form-1",
  version: 1,
  definition: validDefinition,
  publishedAt: now,
  publishedByUserId: "user-1",
  createdAt: now,
};

const db = {
  $transaction: vi.fn(),
  form: {
    create: vi.fn(),
    update: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  formVersion: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
};

type Context = {
  organizationId: string;
  userId: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
};

function setRole(role: Context["role"]) {
  mocks.requireAuthenticatedTenantContext.mockReturnValue({
    organizationId: "org-1",
    userId: "user-1",
    role,
  });
}

function lastAuditCall() {
  return db.auditLog.create.mock.calls.at(-1)?.[0] as
    | {
        data: {
          actorUserId: string;
          entityType: string;
          entityId: string;
          action: string;
          changedFields: string[];
          metadata: unknown;
        };
      }
    | undefined;
}

describe("server/services/forms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tenantDb.mockReturnValue(db);
    setRole("OWNER");
    db.$transaction.mockImplementation(
      async (callback: (client: typeof db) => unknown) => callback(db),
    );
    db.form.create.mockResolvedValue(formRecord);
    db.form.update.mockResolvedValue(formRecord);
    db.form.findFirst.mockResolvedValue(formRecord);
    db.form.findMany.mockResolvedValue([formRecord]);
    db.form.count.mockResolvedValue(1);
    db.formVersion.create.mockResolvedValue(versionRecord);
    db.formVersion.findFirst.mockResolvedValue(versionRecord);
    db.formVersion.findMany.mockResolvedValue([versionRecord]);
    db.auditLog.create.mockResolvedValue({ id: "audit-1" });
  });

  it("lista formulários com filtros de status, busca e paginação", async () => {
    db.form.count.mockResolvedValue(21);

    const result = await listForms({
      status: "PUBLICADO",
      search: "  previdenciário ",
      page: "2",
      pageSize: "10",
    });

    expect(result).toEqual({
      items: [formRecord],
      total: 21,
      page: 2,
      pageSize: 10,
      totalPages: 3,
    });
    expect(db.form.findMany).toHaveBeenCalledWith({
      where: {
        AND: [
          { status: "PUBLICADO" },
          {
            OR: [
              { name: { contains: "previdenciário", mode: "insensitive" } },
              {
                description: {
                  contains: "previdenciário",
                  mode: "insensitive",
                },
              },
              { area: { contains: "previdenciário", mode: "insensitive" } },
            ],
          },
        ],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: 10,
      take: 10,
    });
    expect(db.form.count).toHaveBeenCalledWith({
      where: {
        AND: [{ status: "PUBLICADO" }, expect.any(Object)],
      },
    });
  });

  it("lista todos os status sem filtros quando recebe entrada vazia", async () => {
    await listForms({});

    expect(db.form.findMany).toHaveBeenCalledWith({
      where: undefined,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: 0,
      take: 10,
    });
  });

  it("busca formulário com a última versão publicada e trata ausência/id inválido", async () => {
    const found = await getForm(" form-1 ");

    expect(found).toEqual({ ...formRecord, latestVersion: versionRecord });
    expect(db.form.findFirst).toHaveBeenCalledWith({
      where: { id: "form-1" },
    });
    expect(db.formVersion.findFirst).toHaveBeenCalledWith({
      where: { formId: "form-1" },
      orderBy: [{ version: "desc" }, { id: "desc" }],
    });

    db.formVersion.findFirst.mockResolvedValueOnce(null);
    await expect(getForm("form-1")).resolves.toEqual({
      ...formRecord,
      latestVersion: null,
    });

    db.form.findFirst.mockResolvedValueOnce(null);
    await expect(getForm("form-x")).rejects.toBeInstanceOf(FormNotFoundError);

    await expect(getForm("   ")).rejects.toBeInstanceOf(FormNotFoundError);
    expect(db.form.findFirst).toHaveBeenCalledTimes(3);
  });

  it("lista versões somente após confirmar que o formulário existe", async () => {
    const versions = await listFormVersions("form-1");

    expect(versions).toEqual([versionRecord]);
    expect(db.form.findFirst).toHaveBeenCalledWith({
      where: { id: "form-1" },
      select: { id: true },
    });
    expect(db.formVersion.findMany).toHaveBeenCalledWith({
      where: { formId: "form-1" },
      orderBy: [{ version: "desc" }, { id: "desc" }],
    });

    db.form.findFirst.mockResolvedValueOnce(null);
    await expect(listFormVersions("form-x")).rejects.toBeInstanceOf(
      FormNotFoundError,
    );
  });

  it("cria rascunho na transação e audita apenas nomes de campos do cabeçalho", async () => {
    const result = await createForm({
      name: "  Coleta previdenciária ",
      description: " Documentos iniciais ",
      area: "Previdenciário",
      definition: validDefinition,
    });

    expect(result).toBe(formRecord);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.form.create).toHaveBeenCalledWith({
      data: {
        name: "Coleta previdenciária",
        description: "Documentos iniciais",
        area: "Previdenciário",
        status: "RASCUNHO",
        currentVersion: 0,
        draftDefinition: validDefinition,
      },
    });

    const audit = lastAuditCall();
    expect(audit?.data).toMatchObject({
      actorUserId: "user-1",
      entityType: "form",
      entityId: "form-1",
      action: "form.created",
      changedFields: ["area", "description", "name"],
      metadata: undefined,
    });
    expect(JSON.stringify(audit)).not.toContain("Nome completo");
    expect(JSON.stringify(audit)).not.toContain("Previdenciário");
    expect(JSON.stringify(audit)).not.toContain("draftDefinition");
  });

  it("cria formulário com definição vazia por padrão e rejeita entrada inválida", async () => {
    await createForm({ name: "Formulário inicial" });

    expect(db.form.create).toHaveBeenCalledWith({
      data: {
        name: "Formulário inicial",
        description: null,
        area: null,
        status: "RASCUNHO",
        currentVersion: 0,
        draftDefinition: { fields: [] },
      },
    });

    await expect(
      createForm({ name: "A", organizationId: "org-forjada" }),
    ).rejects.toThrow();
    expect(db.form.create).toHaveBeenCalledTimes(1);
  });

  it("atualiza rascunho, transforma publicado em rascunho e audita sem valores de definição", async () => {
    const updated = await updateDraft("form-1", {
      name: "Novo nome",
      description: "Nova descrição",
      area: "",
      definition: validDefinition,
    });

    expect(updated).toBe(formRecord);
    expect(db.form.update).toHaveBeenCalledWith({
      where: { id: "form-1" },
      data: {
        name: "Novo nome",
        description: "Nova descrição",
        area: null,
        status: "RASCUNHO",
        draftDefinition: validDefinition,
      },
    });

    const audit = lastAuditCall();
    expect(audit?.data).toMatchObject({
      entityType: "form",
      entityId: "form-1",
      action: "form.updated",
      changedFields: ["area", "description", "name"],
    });
    expect(JSON.stringify(audit)).not.toContain("Novo nome");
    expect(JSON.stringify(audit)).not.toContain("Nova descrição");
    expect(JSON.stringify(audit)).not.toContain("Nome completo");

    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      status: "PUBLICADO",
      currentVersion: 1,
    });
    await updateDraft("form-1", {
      name: "Coleta previdenciária",
      description: "Documentos iniciais",
      area: "Previdenciário",
      definition: validDefinition,
    });
    expect(db.form.update).toHaveBeenLastCalledWith({
      where: { id: "form-1" },
      data: expect.objectContaining({ status: "RASCUNHO" }),
    });
    expect(lastAuditCall()?.data.changedFields).toEqual(["status"]);
  });

  it("rejeita edição de formulário arquivado ou inexistente e definição inválida", async () => {
    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      status: "ARQUIVADO",
      archivedAt: now,
    });

    await expect(
      updateDraft("form-1", {
        name: "Novo nome",
        description: "",
        area: "",
        definition: validDefinition,
      }),
    ).rejects.toBeInstanceOf(FormArchivedError);

    db.form.findFirst.mockResolvedValueOnce(null);
    await expect(
      updateDraft("form-x", {
        name: "Novo nome",
        description: "",
        area: "",
        definition: validDefinition,
      }),
    ).rejects.toBeInstanceOf(FormNotFoundError);

    await expect(
      updateDraft("form-1", {
        name: "Novo nome",
        description: "",
        area: "",
        definition: {
          fields: [
            {
              id: "selecao",
              type: "SELECAO_UNICA",
              label: "Seleção",
              helpText: null,
              required: true,
              order: 0,
            },
          ],
        },
      }),
    ).rejects.toThrow();
    expect(db.form.update).not.toHaveBeenCalled();
  });

  it("publica somente para OWNER/ADMIN, cria versão imutável e atualiza o formulário", async () => {
    db.form.update.mockImplementationOnce(async ({ data }) => ({
      ...formRecord,
      ...data,
    }));
    const published = await publishForm("form-1");

    expect(published).toEqual({
      ...formRecord,
      status: "PUBLICADO",
      currentVersion: 1,
      latestVersion: versionRecord,
    });
    expect(db.formVersion.create).toHaveBeenCalledWith({
      data: {
        formId: "form-1",
        version: 1,
        definition: validDefinition,
        publishedAt: expect.any(Date),
        publishedByUserId: "user-1",
      },
    });
    expect(db.form.update).toHaveBeenCalledWith({
      where: { id: "form-1" },
      data: {
        status: "PUBLICADO",
        currentVersion: 1,
        draftDefinition: validDefinition,
      },
    });

    const audit = lastAuditCall();
    expect(audit?.data).toMatchObject({
      entityType: "form",
      entityId: "form-1",
      action: "form.published",
      changedFields: ["status"],
      metadata: undefined,
    });
    expect(JSON.stringify(audit)).not.toContain("Nome completo");
    expect(JSON.stringify(audit)).not.toContain("Previdenciário");

    setRole("ADMIN");
    db.formVersion.create.mockResolvedValueOnce({
      ...versionRecord,
      version: 2,
    });
    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      status: "RASCUNHO",
      currentVersion: 1,
    });
    await publishForm("form-1");
    expect(db.formVersion.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ version: 2 }),
    });
  });

  it("impede MEMBER de publicar ou arquivar", async () => {
    setRole("MEMBER");

    await expect(publishForm("form-1")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(archiveForm("form-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.formVersion.create).not.toHaveBeenCalled();
  });

  it("rejeita publicação sem campos, já publicado, arquivado, inexistente ou definição inválida", async () => {
    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      draftDefinition: { fields: [] },
    });
    await expect(publishForm("form-1")).rejects.toBeInstanceOf(
      FormWithoutFieldsError,
    );

    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      status: "PUBLICADO",
      currentVersion: 1,
    });
    await expect(publishForm("form-1")).rejects.toBeInstanceOf(
      FormAlreadyPublishedError,
    );

    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      status: "ARQUIVADO",
      archivedAt: now,
    });
    await expect(publishForm("form-1")).rejects.toBeInstanceOf(
      FormArchivedError,
    );

    db.form.findFirst.mockResolvedValueOnce(null);
    await expect(publishForm("form-x")).rejects.toBeInstanceOf(
      FormNotFoundError,
    );

    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      draftDefinition: { fields: [{ id: "x", type: "TIPO" }] },
    });
    await expect(publishForm("form-1")).rejects.toBeInstanceOf(
      InvalidFormDefinitionError,
    );
    expect(db.formVersion.create).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("converte violação de unicidade em já publicado", async () => {
    db.formVersion.create.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );

    await expect(publishForm("form-1")).rejects.toBeInstanceOf(
      FormAlreadyPublishedError,
    );
  });

  it("arquiva de forma idempotente e audita mudança de status", async () => {
    db.form.update.mockResolvedValueOnce({
      ...formRecord,
      status: "ARQUIVADO",
      archivedAt: now,
    });

    const archived = await archiveForm("form-1");

    expect(archived.status).toBe("ARQUIVADO");
    expect(db.form.update).toHaveBeenCalledWith({
      where: { id: "form-1" },
      data: { status: "ARQUIVADO", archivedAt: expect.any(Date) },
    });
    expect(lastAuditCall()?.data).toMatchObject({
      action: "form.archived",
      changedFields: ["status"],
    });

    db.form.update.mockClear();
    db.auditLog.create.mockClear();
    db.form.findFirst.mockResolvedValueOnce(archived);

    await expect(archiveForm("form-1")).resolves.toBe(archived);
    expect(db.form.update).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();

    db.form.findFirst.mockResolvedValueOnce(null);
    await expect(archiveForm("form-x")).rejects.toBeInstanceOf(
      FormNotFoundError,
    );
  });

  it("duplica formulário como rascunho com sufixo e nome limitado", async () => {
    const result = await duplicateForm("form-1");

    expect(result).toBe(formRecord);
    expect(db.form.create).toHaveBeenCalledWith({
      data: {
        name: "Coleta previdenciária (cópia)",
        description: "Documentos iniciais",
        area: "Previdenciário",
        status: "RASCUNHO",
        currentVersion: 0,
        draftDefinition: validDefinition,
      },
    });
    expect(lastAuditCall()?.data).toMatchObject({
      action: "form.created",
      changedFields: ["area", "description", "name"],
    });

    db.form.findFirst.mockResolvedValueOnce({
      ...formRecord,
      name: "x".repeat(200),
    });
    await duplicateForm("form-1");
    const duplicatedName = (
      db.form.create.mock.calls.at(-1)?.[0] as {
        data: { name: string };
      }
    ).data.name;
    expect(duplicatedName.length).toBeLessThanOrEqual(200);
    expect(duplicatedName.endsWith(" (cópia)")).toBe(true);

    db.form.findFirst.mockResolvedValueOnce(null);
    await expect(duplicateForm("form-x")).rejects.toBeInstanceOf(
      FormNotFoundError,
    );
  });

  it("reverte a transação quando a auditoria falha", async () => {
    db.auditLog.create.mockRejectedValueOnce(new Error("banco indisponível"));

    await expect(
      createForm({
        name: "Formulário",
        description: "",
        area: "",
        definition: validDefinition,
      }),
    ).rejects.toThrow("Não foi possível registrar a auditoria.");
  });
});
