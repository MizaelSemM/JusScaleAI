import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ClientArchivedError,
  CollectionLinkNotFoundError,
  FormNotPublishedError,
  MatterArchivedError,
  MatterNotFoundError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  tenantDb: vi.fn(),
  requireAuthenticatedTenantContext: vi.fn(),
}));

vi.mock("@/lib/tenant-prisma", () => ({ tenantDb: mocks.tenantDb }));
vi.mock("@/lib/tenant-context", () => ({
  requireAuthenticatedTenantContext: mocks.requireAuthenticatedTenantContext,
}));

import {
  createCollectionLink,
  listCollectionLinksForMatter,
  listPublishedFormVersions,
  revokeCollectionLink,
} from "@/server/services/collection-links";

const now = new Date("2026-12-21T12:00:00.000Z");
const future = new Date("2099-01-01T00:00:00.000Z");

const linkRecord = {
  id: "link-1",
  organizationId: "org-1",
  matterId: "matter-1",
  formVersionId: "version-1",
  tokenHash: "hash",
  status: "ATIVO",
  expiresAt: future,
  revokedAt: null,
  createdByUserId: "user-1",
  lastAccessedAt: null,
  accessCount: 0,
  createdAt: now,
  updatedAt: now,
};

const linkWithVersion = {
  ...linkRecord,
  formVersion: {
    version: 1,
    publishedAt: now,
    form: { id: "form-1", name: "Coleta", status: "PUBLICADO" },
  },
};

const db = {
  $transaction: vi.fn(),
  matter: { findFirst: vi.fn(), findMany: vi.fn() },
  client: { findFirst: vi.fn() },
  form: { findMany: vi.fn() },
  formVersion: { findFirst: vi.fn(), findMany: vi.fn() },
  collectionLink: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  auditLog: { create: vi.fn() },
};

function lastAudit() {
  return db.auditLog.create.mock.calls.at(-1)?.[0] as
    | { data: { action: string; changedFields: string[]; entityType: string } }
    | undefined;
}

describe("server/services/collection-links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tenantDb.mockReturnValue(db);
    mocks.requireAuthenticatedTenantContext.mockReturnValue({
      organizationId: "org-1",
      userId: "user-1",
      role: "MEMBER",
    });
    db.$transaction.mockImplementation(
      async (cb: (client: typeof db) => unknown) => cb(db),
    );
    db.matter.findFirst.mockResolvedValue({
      ...linkRecord,
      id: "matter-1",
      archivedAt: null,
      status: "EM_ANDAMENTO",
      client: { id: "client-1", archivedAt: null },
    });
    db.formVersion.findFirst.mockResolvedValue({
      id: "version-1",
      form: {
        id: "form-1",
        name: "Coleta",
        status: "PUBLICADO",
        archivedAt: null,
      },
    });
    db.collectionLink.create.mockResolvedValue(linkRecord);
    db.collectionLink.findFirst.mockResolvedValue(linkWithVersion);
    db.collectionLink.findMany.mockResolvedValue([linkWithVersion]);
    db.collectionLink.update.mockResolvedValue({
      ...linkRecord,
      status: "REVOGADO",
      revokedAt: now,
    });
    db.auditLog.create.mockResolvedValue({ id: "audit-1" });
    db.form.findMany.mockResolvedValue([
      { id: "form-1", name: "Coleta", currentVersion: 1 },
    ]);
    db.formVersion.findMany.mockResolvedValue([
      { id: "version-1", formId: "form-1", version: 1 },
    ]);
  });

  it("cria link com token exibido uma vez, hash e auditoria sem valores", async () => {
    const result = await createCollectionLink({
      matterId: "matter-1",
      formVersionId: "version-1",
      expiresInDays: "7",
    });

    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.link).toMatchObject({
      id: "link-1",
      status: "ATIVO",
      formVersion: { version: 1 },
    });
    const createArgs = db.collectionLink.create.mock.calls[0]?.[0] as {
      data: {
        matterId: string;
        formVersionId: string;
        tokenHash: string;
        createdByUserId: string;
      };
    };
    expect(createArgs.data).toMatchObject({
      matterId: "matter-1",
      formVersionId: "version-1",
      createdByUserId: "user-1",
    });
    expect(createArgs.data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createArgs.data.tokenHash).not.toBe(result.token);
    expect(JSON.stringify(createArgs)).not.toHaveProperty("data.token");

    expect(lastAudit()?.data).toMatchObject({
      entityType: "collection_link",
      entityId: "link-1",
      action: "collection_link.created",
    });
    expect(lastAudit()?.data.changedFields).toEqual([
      "expiresAt",
      "formVersionId",
      "matterId",
    ]);
    expect(JSON.stringify(lastAudit())).not.toContain(result.token);
  });

  it("rejeita atendimento ausente/arquivado e cliente arquivado", async () => {
    db.matter.findFirst.mockResolvedValueOnce(null);
    await expect(
      createCollectionLink({
        matterId: "matter-x",
        formVersionId: "version-1",
      }),
    ).rejects.toBeInstanceOf(MatterNotFoundError);

    db.matter.findFirst.mockResolvedValueOnce({
      ...linkRecord,
      archivedAt: now,
      client: { id: "client-1", archivedAt: null },
    });
    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
      }),
    ).rejects.toBeInstanceOf(MatterArchivedError);

    db.matter.findFirst.mockResolvedValueOnce({
      ...linkRecord,
      archivedAt: null,
      client: { id: "client-1", archivedAt: now },
    });
    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
      }),
    ).rejects.toBeInstanceOf(ClientArchivedError);
    expect(db.collectionLink.create).not.toHaveBeenCalled();
  });

  it("exige versão existente e bloqueia formulário arquivado", async () => {
    db.formVersion.findFirst.mockResolvedValueOnce(null);
    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-x",
      }),
    ).rejects.toBeInstanceOf(FormNotPublishedError);

    db.formVersion.findFirst.mockResolvedValueOnce({
      id: "version-1",
      form: {
        id: "form-1",
        name: "Coleta",
        status: "ARQUIVADO",
        archivedAt: now,
      },
    });
    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
      }),
    ).rejects.toBeInstanceOf(FormNotPublishedError);

    db.formVersion.findFirst.mockResolvedValueOnce({
      id: "version-1",
      form: {
        id: "form-1",
        name: "Coleta",
        status: "RASCUNHO",
        archivedAt: now,
      },
    });
    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
      }),
    ).rejects.toBeInstanceOf(FormNotPublishedError);
    expect(db.collectionLink.create).not.toHaveBeenCalled();
  });

  it("aceita versão publicada de formulário com alterações não publicadas", async () => {
    db.formVersion.findFirst.mockResolvedValueOnce({
      id: "version-1",
      form: {
        id: "form-1",
        name: "Coleta",
        status: "RASCUNHO",
        archivedAt: null,
      },
    });

    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
      }),
    ).resolves.toMatchObject({ link: { status: "ATIVO" } });
    expect(db.collectionLink.create).toHaveBeenCalledTimes(1);
  });

  it("recusa datas fora do intervalo permitido", async () => {
    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
        expiresInDays: 99,
      }),
    ).rejects.toThrow();
    expect(db.collectionLink.create).not.toHaveBeenCalled();
  });

  it("lista versões publicadas e links do atendimento", async () => {
    await expect(listPublishedFormVersions()).resolves.toEqual([
      { id: "version-1", name: "Coleta · v1" },
    ]);
    expect(db.form.findMany).toHaveBeenCalledWith({
      where: {
        currentVersion: { gt: 0 },
        status: { not: "ARQUIVADO" },
        archivedAt: null,
      },
      select: { id: true, name: true, currentVersion: true },
      orderBy: [{ name: "asc" }],
    });
    expect(db.formVersion.findMany).toHaveBeenCalledWith({
      where: { formId: { in: ["form-1"] } },
      select: { id: true, formId: true, version: true },
    });

    db.form.findMany.mockResolvedValueOnce([
      { id: "form-2", name: "Outra coleta", currentVersion: 2 },
    ]);
    db.formVersion.findMany.mockResolvedValueOnce([
      { id: "version-1", formId: "form-2", version: 1 },
      { id: "version-2", formId: "form-2", version: 2 },
    ]);
    await expect(listPublishedFormVersions()).resolves.toEqual([
      { id: "version-2", name: "Outra coleta · v2" },
    ]);

    await expect(listCollectionLinksForMatter("matter-1")).resolves.toEqual([
      {
        id: "link-1",
        status: "ATIVO",
        expiresAt: future,
        revokedAt: null,
        createdAt: now,
        lastAccessedAt: null,
        accessCount: 0,
        submittedAt: null,
        formVersion: {
          version: 1,
          publishedAt: now,
          form: { id: "form-1", name: "Coleta", status: "PUBLICADO" },
        },
      },
    ]);

    db.matter.findFirst.mockResolvedValueOnce(null);
    await expect(
      listCollectionLinksForMatter("matter-x"),
    ).rejects.toBeInstanceOf(MatterNotFoundError);
  });

  it("revoga link ativo, é idempotente e audita sem valores", async () => {
    const revoked = await revokeCollectionLink({ linkId: "link-1" });

    expect(revoked).toMatchObject({ status: "REVOGADO" });
    expect(db.collectionLink.update).toHaveBeenCalledWith({
      where: { id: "link-1" },
      data: { status: "REVOGADO", revokedAt: expect.any(Date) },
    });
    expect(lastAudit()?.data).toMatchObject({
      entityType: "collection_link",
      action: "collection_link.revoked",
      changedFields: ["status"],
    });

    db.auditLog.create.mockClear();
    db.collectionLink.update.mockClear();
    db.collectionLink.findFirst.mockResolvedValueOnce({
      ...linkRecord,
      status: "REVOGADO",
      revokedAt: now,
    });
    await expect(
      revokeCollectionLink({ linkId: "link-1" }),
    ).resolves.toMatchObject({ status: "REVOGADO" });
    expect(db.collectionLink.update).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();

    db.collectionLink.findFirst.mockResolvedValueOnce(null);
    await expect(
      revokeCollectionLink({ linkId: "link-x" }),
    ).rejects.toBeInstanceOf(CollectionLinkNotFoundError);
  });

  it("reverte a transação quando a auditoria falha", async () => {
    db.auditLog.create.mockRejectedValueOnce(new Error("falha"));

    await expect(
      createCollectionLink({
        matterId: "matter-1",
        formVersionId: "version-1",
      }),
    ).rejects.toThrow("Não foi possível registrar a auditoria.");
  });
});
