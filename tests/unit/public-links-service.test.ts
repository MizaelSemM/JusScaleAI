import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const counterState = vi.hoisted(() => ({
  rows: new Map<
    string,
    {
      scope: string;
      keyHash: string;
      windowStart: Date;
      count: number;
      expiresAt: Date;
    }
  >(),
}));

function counterKey(where: {
  scope: string;
  keyHash: string;
  windowStart: Date | string;
}): string {
  return `${where.scope}|${where.keyHash}|${new Date(where.windowStart).toISOString()}`;
}

const mocks = vi.hoisted(() => ({
  prismaBase: {
    collectionLink: { findUnique: vi.fn() },
    organization: { findUnique: vi.fn() },
    uploadedFile: { findMany: vi.fn() },
    rateLimitCounter: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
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
import { deriveRotatingSalt, hashRateLimitKey } from "@/lib/rate-limit";
import { PublicRateLimitError } from "@/server/errors";
import {
  consumePublicActionRateLimit,
  consumePublicPageRateLimit,
  findExpiredPendingUploads,
  findOrphanConfirmedUploads,
  PUBLIC_FORM_TITLE,
  purgeExpiredRateLimitCounters,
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
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    counterState.rows.clear();
    mocks.prismaBase.rateLimitCounter.upsert.mockImplementation(
      async ({
        where,
        create,
        update,
      }: {
        where: {
          scope_keyHash_windowStart: {
            scope: string;
            keyHash: string;
            windowStart: Date;
          };
        };
        create: {
          scope: string;
          keyHash: string;
          windowStart: Date;
          count: number;
          expiresAt: Date;
        };
        update: { count: { increment: number } };
      }) => {
        const composite = where.scope_keyHash_windowStart;
        const key = counterKey(composite);
        const existing = counterState.rows.get(key);
        if (existing) {
          existing.count += update.count.increment;
          return { count: existing.count };
        }
        counterState.rows.set(key, {
          scope: create.scope,
          keyHash: create.keyHash,
          windowStart: create.windowStart,
          count: create.count,
          expiresAt: create.expiresAt,
        });
        return { count: create.count };
      },
    );
    mocks.prismaBase.rateLimitCounter.findUnique.mockImplementation(
      async ({
        where,
      }: {
        where: {
          scope_keyHash_windowStart: {
            scope: string;
            keyHash: string;
            windowStart: Date;
          };
        };
      }) => {
        const row = counterState.rows.get(
          counterKey(where.scope_keyHash_windowStart),
        );
        return row ? { count: row.count } : null;
      },
    );
    mocks.prismaBase.rateLimitCounter.deleteMany.mockImplementation(
      async ({ where }: { where: { expiresAt: { lte: Date } } }) => {
        let count = 0;
        for (const [key, row] of counterState.rows) {
          if (row.expiresAt.getTime() <= where.expiresAt.lte.getTime()) {
            counterState.rows.delete(key);
            count += 1;
          }
        }
        return { count };
      },
    );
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
      form: {
        name: "Coleta",
        description: "Descrição",
        status: "PUBLICADO",
        archivedAt: null,
      },
    });
    db.formResponse.findFirst.mockResolvedValue(null);
    db.collectionLink.update.mockResolvedValue({ id: "link-1" });
    mocks.prismaBase.uploadedFile.findMany.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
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

  it("resolve versão publicada mesmo com alterações não publicadas e bloqueia formulário arquivado ou definição inválida", async () => {
    db.formVersion.findFirst.mockResolvedValueOnce({
      definition,
      form: {
        name: "Coleta",
        description: null,
        status: "RASCUNHO",
        archivedAt: null,
      },
    });
    await expect(resolvePublicLink("token")).resolves.toMatchObject({
      formName: "Coleta",
      definition,
    });

    db.formVersion.findFirst.mockResolvedValueOnce(null);
    expect(await resolvePublicLink("token")).toBeNull();

    db.formVersion.findFirst.mockResolvedValueOnce({
      definition,
      form: {
        name: "Coleta",
        description: null,
        status: "ARQUIVADO",
        archivedAt: now,
      },
    });
    expect(await resolvePublicLink("token")).toBeNull();

    db.formVersion.findFirst.mockResolvedValueOnce({
      definition,
      form: {
        name: "Coleta",
        description: null,
        status: "RASCUNHO",
        archivedAt: now,
      },
    });
    expect(await resolvePublicLink("token")).toBeNull();

    db.formVersion.findFirst.mockResolvedValueOnce({
      definition: { fields: [{ id: "x", type: "TIPO_INVALIDO" }] },
      form: {
        name: "Coleta",
        description: null,
        status: "PUBLICADO",
        archivedAt: null,
      },
    });
    expect(await resolvePublicLink("token")).toBeNull();
  });

  it("retorna null com o mesmo custo de token inválido quando o link já recebeu resposta", async () => {
    db.formResponse.findFirst.mockResolvedValueOnce({
      submittedAt: new Date("2026-12-21T13:00:00.000Z"),
    });

    const ip = "198.51.100.77";
    expect(await resolvePublicLink("token-ja-enviado", { ip })).toBeNull();
    expect(db.collectionLink.update).not.toHaveBeenCalled();

    // A tentativa conta em token_invalid (mesmo bloqueio de link inválido).
    expect(mocks.prismaBase.rateLimitCounter.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          scope_keyHash_windowStart: expect.objectContaining({
            scope: "token_invalid",
          }),
        }),
      }),
    );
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

  it("busca uploads CONFIRMADOS órfãos de links indisponíveis para expurgo", async () => {
    mocks.prismaBase.uploadedFile.findMany.mockResolvedValueOnce([
      { id: "file-2", organizationId: "org-1", storageKey: "org-1/file-2" },
    ]);

    await expect(findOrphanConfirmedUploads(now)).resolves.toEqual([
      { id: "file-2", organizationId: "org-1", storageKey: "org-1/file-2" },
    ]);
    expect(mocks.prismaBase.uploadedFile.findMany).toHaveBeenCalledWith({
      where: {
        status: "CONFIRMADO",
        responseId: null,
        collectionLink: {
          is: {
            OR: [
              { status: { not: "ATIVO" } },
              { revokedAt: { not: null } },
              { expiresAt: { lte: now } },
              { formResponse: { isNot: null } },
            ],
          },
        },
      },
      select: { id: true, organizationId: true, storageKey: true },
      orderBy: { createdAt: "asc" },
    });
  });

  it("aplica token_read 30/min por IP com HMAC e sem persistir IP em claro", async () => {
    const ip = "198.51.100.25";
    for (let i = 0; i < 30; i += 1) {
      await expect(consumePublicPageRateLimit(ip, now)).resolves.toEqual({
        allowed: true,
        retryAfterSeconds: 0,
      });
    }

    await expect(consumePublicPageRateLimit(ip, now)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 60,
    });

    // Outro IP tem contador próprio.
    await expect(
      consumePublicPageRateLimit("203.0.113.77", now),
    ).resolves.toEqual({ allowed: true, retryAfterSeconds: 0 });

    // Janela seguinte reinicia a contagem.
    await expect(
      consumePublicPageRateLimit(ip, new Date(now.getTime() + 60_000)),
    ).resolves.toEqual({ allowed: true, retryAfterSeconds: 0 });

    const expectedKey = hashRateLimitKey({
      ip,
      scope: "token_read",
      secret:
        process.env.RATE_LIMIT_SALT ?? process.env.BETTER_AUTH_SECRET ?? "",
      now,
    });
    const upsertArgs = mocks.prismaBase.rateLimitCounter.upsert.mock.calls.map(
      (call) => call[0],
    );
    const tokenReadCall = upsertArgs.find(
      (arg) => arg.create.scope === "token_read",
    );
    expect(tokenReadCall.where.scope_keyHash_windowStart.keyHash).toBe(
      expectedKey,
    );
    expect(tokenReadCall.where.scope_keyHash_windowStart.keyHash).toMatch(
      /^[0-9a-f]{64}$/,
    );
    expect(JSON.stringify(upsertArgs)).not.toContain(ip);
    expect(JSON.stringify([...counterState.rows.values()])).not.toContain(ip);

    // Sal rotativo muda o hash de um dia para o outro.
    const nextDay = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    expect(
      hashRateLimitKey({
        ip,
        scope: "token_read",
        secret:
          process.env.RATE_LIMIT_SALT ?? process.env.BETTER_AUTH_SECRET ?? "",
        now: nextDay,
      }),
    ).not.toBe(expectedKey);
    expect(
      deriveRotatingSalt(
        process.env.RATE_LIMIT_SALT ?? process.env.BETTER_AUTH_SECRET ?? "",
        now,
      ),
    ).not.toBe(
      deriveRotatingSalt(
        process.env.RATE_LIMIT_SALT ?? process.env.BETTER_AUTH_SECRET ?? "",
        nextDay,
      ),
    );
  });

  it("limita tentativas inválidas (token_invalid) e bloqueia leituras do IP", async () => {
    const ip = "198.51.100.44";
    const keyHash = hashRateLimitKey({
      ip,
      scope: "token_invalid",
      secret:
        process.env.RATE_LIMIT_SALT ?? process.env.BETTER_AUTH_SECRET ?? "",
      now,
    });
    counterState.rows.set(
      counterKey({
        scope: "token_invalid",
        keyHash,
        windowStart: new Date(Math.floor(now.getTime() / 60_000) * 60_000),
      }),
      {
        scope: "token_invalid",
        keyHash,
        windowStart: new Date(Math.floor(now.getTime() / 60_000) * 60_000),
        count: 10,
        expiresAt: new Date(
          Math.floor(now.getTime() / 60_000) * 60_000 + 60_000,
        ),
      },
    );

    await expect(consumePublicPageRateLimit(ip, now)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 60,
    });

    // Tentativa inválida via service também estoura e lança erro genérico.
    mocks.prismaBase.collectionLink.findUnique.mockResolvedValueOnce(null);
    await expect(
      resolvePublicLink("token-inexistente", { ip }),
    ).rejects.toBeInstanceOf(PublicRateLimitError);
  });

  it("aplica escopos de ação distintos, janela expira e expurgo remove janelas vencidas", async () => {
    const ip = "198.51.100.50";
    for (let i = 0; i < 10; i += 1) {
      await consumePublicActionRateLimit("submit", ip, now);
    }
    await expect(
      consumePublicActionRateLimit("submit", ip, now),
    ).rejects.toBeInstanceOf(PublicRateLimitError);

    // Escopo diferente não é afetado pelo bloqueio de submit.
    await expect(
      consumePublicActionRateLimit("upload_start", ip, now),
    ).resolves.toBeUndefined();

    // Nova janela libera novamente.
    await expect(
      consumePublicActionRateLimit(
        "submit",
        ip,
        new Date(now.getTime() + 61_000),
      ),
    ).resolves.toBeUndefined();

    // Primeiro hit de janela nova dispara expurgo oportunista de janelas antigas.
    const oldWindowExpiresAt = new Date(now.getTime() + 1_000);
    counterState.rows.set("old", {
      scope: "token_read",
      keyHash: "a".repeat(64),
      windowStart: new Date(now.getTime() - 120_000),
      count: 1,
      expiresAt: oldWindowExpiresAt,
    });
    await consumePublicActionRateLimit(
      "submit",
      "203.0.113.9",
      new Date(now.getTime() + 120_000),
    );
    expect(mocks.prismaBase.rateLimitCounter.upsert).toHaveBeenCalled();

    counterState.rows.set("expired-1", {
      scope: "token_read",
      keyHash: "b".repeat(64),
      windowStart: new Date(0),
      count: 1,
      expiresAt: new Date(now.getTime() - 1),
    });
    await expect(
      purgeExpiredRateLimitCounters(new Date(now.getTime())),
    ).resolves.toEqual({ deleted: 1 });
    expect(counterState.rows.has("expired-1")).toBe(false);
  });
});
