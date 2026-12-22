import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prismaBase: {
    collectionLink: { findUnique: vi.fn() },
    organization: { findUnique: vi.fn() },
    uploadedFile: { findMany: vi.fn() },
  },
  runWithPublicTenant: vi.fn(),
  tenantDb: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prismaBase: mocks.prismaBase }));
vi.mock("@/lib/tenant-context", () => ({
  runWithPublicTenant: mocks.runWithPublicTenant,
}));
vi.mock("@/lib/tenant-prisma", () => ({ tenantDb: mocks.tenantDb }));

import { hashCollectionToken } from "@/lib/collection-token";
import {
  findExpiredPendingUploads,
  PUBLIC_FORM_TITLE,
  resolvePublicLink,
  withResolvedPublicLink,
} from "@/server/services/public-links";

const future = new Date("2099-01-01T00:00:00.000Z");
const now = new Date("2026-12-21T12:00:00.000Z");

const definition = {
  fields: [
    {
      id: "nome",
      type: "TEXTO_CURTO",
      label: "Nome",
      helpText: null,
      required: true,
      order: 0,
    },
  ],
};

const link = {
  id: "link-1",
  organizationId: "org-1",
  matterId: "matter-1",
  formVersionId: "version-1",
  status: "ATIVO",
  expiresAt: future,
  revokedAt: null,
};

const db = {
  matter: { findFirst: vi.fn() },
  formVersion: { findFirst: vi.fn() },
  formResponse: { findFirst: vi.fn() },
  collectionLink: { update: vi.fn() },
};

describe("server/services/public-links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prismaBase.collectionLink.findUnique.mockResolvedValue(link);
    mocks.prismaBase.organization.findUnique.mockResolvedValue({
      name: "Escritório Teste",
    });
    mocks.runWithPublicTenant.mockImplementation(
      (_organizationId: string, cb: () => unknown) => cb(),
    );
    mocks.tenantDb.mockReturnValue(db);
    db.matter.findFirst.mockResolvedValue({
      status: "EM_ANDAMENTO",
      archivedAt: null,
      client: { archivedAt: null },
    });
    db.formVersion.findFirst.mockResolvedValue({
      definition,
      form: { name: "Coleta", description: "Descrição", status: "PUBLICADO" },
    });
    db.formResponse.findFirst.mockResolvedValue(null);
    db.collectionLink.update.mockResolvedValue({ id: "link-1" });
    mocks.prismaBase.uploadedFile.findMany.mockResolvedValue([]);
  });

  it("resolve link válido sem expor PII e incrementa acesso atomicamente", async () => {
    const token = "token-valido-123456789";
    const view = await resolvePublicLink(token);

    expect(view).toMatchObject({
      organizationName: "Escritório Teste",
      title: PUBLIC_FORM_TITLE,
      formName: "Coleta",
      formDescription: "Descrição",
      definition,
    });
    expect(view?.submissionKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const serialized = JSON.stringify(view);
    for (const pii of [
      "cliente",
      "CPF",
      "documento",
      "matter-1",
      "org-1",
      token,
    ]) {
      expect(serialized.toLowerCase()).not.toContain(pii.toLowerCase());
    }

    expect(mocks.prismaBase.collectionLink.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: hashCollectionToken(token) },
      select: expect.any(Object),
    });
    expect(mocks.runWithPublicTenant).toHaveBeenCalledWith(
      "org-1",
      expect.any(Function),
    );
    expect(db.collectionLink.update).toHaveBeenCalledWith({
      where: { id: "link-1" },
      data: {
        accessCount: { increment: 1 },
        lastAccessedAt: expect.any(Date),
      },
    });
  });

  it("retorna null de forma idêntica para token inválido, ausente, expirado e revogado", async () => {
    const tokens = [null, undefined, "", "inexistente"];
    const results = [];

    mocks.prismaBase.collectionLink.findUnique.mockResolvedValue(null);
    for (const token of tokens) {
      results.push(await resolvePublicLink(token));
    }

    results.push(await resolvePublicLink("qualquer-token"));

    mocks.prismaBase.collectionLink.findUnique.mockResolvedValue({
      ...link,
      status: "REVOGADO",
    });
    results.push(await resolvePublicLink("revogado"));

    mocks.prismaBase.collectionLink.findUnique.mockResolvedValue({
      ...link,
      status: "ATIVO",
      expiresAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    results.push(await resolvePublicLink("expirado"));

    mocks.prismaBase.collectionLink.findUnique.mockResolvedValue({
      ...link,
      revokedAt: now,
    });
    results.push(await resolvePublicLink("revogado-por-data"));

    expect(results).toEqual(Array(results.length).fill(null));
    expect(db.collectionLink.update).not.toHaveBeenCalled();
  });

  it("invalida link quando atendimento ou cliente foi arquivado/concluído", async () => {
    const cases = [
      { status: "ARQUIVADO", archivedAt: null, client: { archivedAt: null } },
      { status: "CONCLUIDO", archivedAt: null, client: { archivedAt: null } },
      {
        status: "EM_ANDAMENTO",
        archivedAt: now,
        client: { archivedAt: null },
      },
      { status: "EM_ANDAMENTO", archivedAt: null, client: { archivedAt: now } },
    ];

    for (const matter of cases) {
      db.matter.findFirst.mockResolvedValueOnce(matter);
      expect(await resolvePublicLink("token")).toBeNull();
    }

    db.matter.findFirst.mockResolvedValueOnce(null);
    expect(await resolvePublicLink("token")).toBeNull();
    expect(db.collectionLink.update).not.toHaveBeenCalled();
  });

  it("não resolve dados quando o formulário não está publicado ou a definição é inválida", async () => {
    db.formVersion.findFirst.mockResolvedValueOnce(null);
    expect(await resolvePublicLink("token")).toBeNull();

    db.formVersion.findFirst.mockResolvedValueOnce({
      definition,
      form: { name: "Coleta", description: null, status: "RASCUNHO" },
    });
    expect(await resolvePublicLink("token")).toBeNull();

    db.formVersion.findFirst.mockResolvedValueOnce({
      definition: { fields: [{ id: "x", type: "TIPO_INVALIDO" }] },
      form: { name: "Coleta", description: null, status: "PUBLICADO" },
    });
    expect(await resolvePublicLink("token")).toBeNull();
  });

  it("retorna null quando o link já recebeu resposta", async () => {
    db.formResponse.findFirst.mockResolvedValueOnce({
      submittedAt: new Date("2026-12-21T13:00:00.000Z"),
    });

    expect(await resolvePublicLink("token-ja-enviado")).toBeNull();
    expect(db.collectionLink.update).not.toHaveBeenCalled();
  });

  it("executa handler no contexto público revalidando link já concluído quando permitido", async () => {
    const submittedAt = new Date("2026-12-21T13:00:00.000Z");
    db.formResponse.findFirst.mockResolvedValueOnce({ submittedAt });
    const handler = vi.fn(
      async (resolved: { linkId: string; submittedAt: Date | null }) => ({
        linkId: resolved.linkId,
        submittedAt: resolved.submittedAt,
      }),
    );

    const result = await withResolvedPublicLink(
      "token-acao",
      { allowSubmitted: true, recordAccess: false },
      handler,
    );

    expect(result).toEqual({ linkId: "link-1", submittedAt });
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        linkId: "link-1",
        organizationId: "org-1",
        matterId: "matter-1",
        formVersionId: "version-1",
        submittedAt,
      }),
    );
    expect(db.collectionLink.update).not.toHaveBeenCalled();

    const blockedHandler = vi.fn();
    db.formResponse.findFirst.mockResolvedValueOnce({ submittedAt });
    await expect(
      withResolvedPublicLink(
        "token-bloqueado",
        { allowSubmitted: false, recordAccess: false },
        blockedHandler,
      ),
    ).resolves.toBeNull();
    expect(blockedHandler).not.toHaveBeenCalled();

    db.formResponse.findFirst.mockResolvedValue(null);
    const actionCalls = [];
    for (let index = 0; index < 11; index += 1) {
      actionCalls.push(
        await withResolvedPublicLink(
          "token-acoes-rate-limit",
          { allowSubmitted: false, recordAccess: false },
          () => true,
        ),
      );
    }
    expect(actionCalls).toEqual(Array(11).fill(true));
  });

  it("busca uploads PENDENTES antigos para expurgo no módulo de sistema", async () => {
    const cutoff = new Date("2026-12-20T12:00:00.000Z");
    mocks.prismaBase.uploadedFile.findMany.mockResolvedValueOnce([
      { id: "file-1", organizationId: "org-1", storageKey: "org-1/file-1" },
    ]);

    await expect(findExpiredPendingUploads(cutoff)).resolves.toEqual([
      { id: "file-1", organizationId: "org-1", storageKey: "org-1/file-1" },
    ]);
    expect(mocks.prismaBase.uploadedFile.findMany).toHaveBeenCalledWith({
      where: { status: "PENDENTE", createdAt: { lt: cutoff } },
      select: { id: true, organizationId: true, storageKey: true },
      orderBy: { createdAt: "asc" },
    });
  });

  it("aplica limite básico de tentativas por janela sem registrar IP", async () => {
    const token = "token-rate-limit";
    for (let i = 0; i < 10; i += 1) {
      expect(await resolvePublicLink(token)).not.toBeNull();
    }

    expect(await resolvePublicLink(token)).toBeNull();
    expect(mocks.prismaBase.collectionLink.findUnique).toHaveBeenCalledTimes(
      10,
    );
    expect(JSON.stringify(mocks)).not.toContain("192.168");
  });
});
