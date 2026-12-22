import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FileNotFoundError,
  FileUnavailableError,
  MatterNotFoundError,
} from "@/server/errors";
import { DOWNLOAD_URL_MAX_TTL_SECONDS } from "@/lib/storage/types";

const mocks = vi.hoisted(() => ({
  tenantDb: vi.fn(),
  requireAuthenticatedTenantContext: vi.fn(),
  getFileStorage: vi.fn(),
  recordAudit: vi.fn(),
}));

vi.mock("@/lib/tenant-prisma", () => ({ tenantDb: mocks.tenantDb }));
vi.mock("@/lib/tenant-context", () => ({
  requireAuthenticatedTenantContext: mocks.requireAuthenticatedTenantContext,
}));
vi.mock("@/lib/storage", () => ({
  getFileStorage: mocks.getFileStorage,
}));
vi.mock("@/server/services/audit", () => ({
  recordAudit: mocks.recordAudit,
}));

import {
  getFileDownloadUrl,
  getResponseForMatter,
  listFilesForMatter,
} from "@/server/services/responses";

const definition = {
  fields: [
    {
      id: "documentos",
      type: "ARQUIVO",
      label: "Documentos",
      helpText: null,
      required: true,
      order: 2,
    },
    {
      id: "nome",
      type: "TEXTO_CURTO",
      label: "Nome completo",
      helpText: null,
      required: true,
      order: 0,
    },
    {
      id: "area",
      type: "SELECAO_UNICA",
      label: "Área",
      helpText: "Escolha a principal",
      required: false,
      order: 1,
      options: [
        { id: "civil", label: "Cível" },
        { id: "trabalhista", label: "Trabalhista" },
      ],
    },
  ],
};

const submittedAt = new Date("2026-12-21T13:00:00.000Z");

const storage = {
  getDownloadUrl: vi.fn(),
};

const db = {
  matter: { findFirst: vi.fn() },
  formResponse: { findFirst: vi.fn(), findMany: vi.fn() },
  formVersion: { findFirst: vi.fn(), findMany: vi.fn() },
  uploadedFile: { findFirst: vi.fn(), findMany: vi.fn() },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tenantDb.mockReturnValue(db);
  mocks.requireAuthenticatedTenantContext.mockReturnValue({
    organizationId: "org-1",
    userId: "user-1",
    role: "MEMBER",
  });
  mocks.getFileStorage.mockReturnValue(storage);
  mocks.recordAudit.mockResolvedValue({ id: "audit-1" });

  db.matter.findFirst.mockResolvedValue({ id: "matter-1" });
  db.formResponse.findFirst.mockResolvedValue(null);
  db.formResponse.findMany.mockResolvedValue([]);
  db.formVersion.findFirst.mockResolvedValue(null);
  db.formVersion.findMany.mockResolvedValue([]);
  db.uploadedFile.findFirst.mockResolvedValue(null);
  db.uploadedFile.findMany.mockResolvedValue([]);
  storage.getDownloadUrl.mockResolvedValue({
    url: "https://storage.exemplo.com/assinado",
    method: "GET",
    expiresAt: new Date(Date.now() + DOWNLOAD_URL_MAX_TTL_SECONDS * 1000),
  });
});

describe("server/services/responses — getResponseForMatter", () => {
  it("valida entrada e escopo do atendimento antes de consultar respostas", async () => {
    await expect(getResponseForMatter({ matterId: "" })).rejects.toThrow();
    expect(db.matter.findFirst).not.toHaveBeenCalled();

    db.matter.findFirst.mockResolvedValueOnce(null);
    await expect(
      getResponseForMatter({ matterId: "matter-1" }),
    ).rejects.toBeInstanceOf(MatterNotFoundError);

    expect(mocks.requireAuthenticatedTenantContext).toHaveBeenCalled();
    expect(db.matter.findFirst).toHaveBeenCalledWith({
      where: { id: "matter-1" },
      select: { id: true },
    });
  });

  it("retorna null quando não há resposta ou versão/definição inválida", async () => {
    await expect(
      getResponseForMatter({ matterId: "matter-1" }),
    ).resolves.toBeNull();

    db.formResponse.findFirst.mockResolvedValueOnce({
      id: "resp-1",
      formVersionId: "version-1",
      answers: { nome: "Maria" },
      submittedAt,
    });
    await expect(
      getResponseForMatter({ matterId: "matter-1" }),
    ).resolves.toBeNull();

    db.formResponse.findFirst.mockResolvedValueOnce({
      id: "resp-1",
      formVersionId: "version-1",
      answers: { nome: "Maria" },
      submittedAt,
    });
    db.formVersion.findFirst.mockResolvedValueOnce({
      version: 1,
      definition: { fields: [{ id: "x", type: "INVALIDO" }] },
      form: { name: "Coleta" },
    });
    await expect(
      getResponseForMatter({ matterId: "matter-1" }),
    ).resolves.toBeNull();
  });

  it("devolve campos ordenados por order com respostas e opções", async () => {
    db.formResponse.findFirst.mockResolvedValue({
      id: "resp-1",
      formVersionId: "version-1",
      answers: { nome: "Maria", area: "civil" },
      submittedAt,
    });
    db.formVersion.findFirst.mockResolvedValue({
      version: 2,
      definition,
      form: { name: "Coleta" },
    });

    const view = await getResponseForMatter("matter-1");

    expect(view).toEqual({
      id: "resp-1",
      submittedAt,
      formName: "Coleta",
      formVersion: 2,
      fields: [
        {
          fieldId: "nome",
          label: "Nome completo",
          type: "TEXTO_CURTO",
          required: true,
          options: [],
          value: "Maria",
        },
        {
          fieldId: "area",
          label: "Área",
          type: "SELECAO_UNICA",
          required: false,
          options: [
            { id: "civil", label: "Cível" },
            { id: "trabalhista", label: "Trabalhista" },
          ],
          value: "civil",
        },
        {
          fieldId: "documentos",
          label: "Documentos",
          type: "ARQUIVO",
          required: true,
          options: [],
          value: null,
        },
      ],
    });

    expect(db.formResponse.findFirst).toHaveBeenCalledWith({
      where: { matterId: "matter-1" },
      orderBy: { submittedAt: "desc" },
    });
  });

  it("trata respostas armazenadas fora do formato objeto como vazias", async () => {
    db.formResponse.findFirst.mockResolvedValueOnce({
      id: "resp-1",
      formVersionId: "version-1",
      answers: ["valor-invalido"],
      submittedAt,
    });
    db.formVersion.findFirst.mockResolvedValueOnce({
      version: 1,
      definition,
      form: { name: "Coleta" },
    });

    const view = await getResponseForMatter({ matterId: "matter-1" });
    expect(view?.fields.every((field) => field.value === null)).toBe(true);
  });
});

describe("server/services/responses — listFilesForMatter", () => {
  it("rejeita atendimento fora da organização e lista vazia sem respostas", async () => {
    await expect(listFilesForMatter({ matterId: "" })).rejects.toThrow();

    db.matter.findFirst.mockResolvedValueOnce(null);
    await expect(
      listFilesForMatter({ matterId: "matter-1" }),
    ).rejects.toBeInstanceOf(MatterNotFoundError);

    await expect(listFilesForMatter({ matterId: "matter-1" })).resolves.toEqual(
      [],
    );
    expect(db.uploadedFile.findMany).not.toHaveBeenCalled();
  });

  it("lista apenas arquivos confirmados das respostas, com rótulo do campo e sem storageKey", async () => {
    db.formResponse.findMany.mockResolvedValue([
      { id: "resp-1", formVersionId: "version-1" },
      { id: "resp-2", formVersionId: "version-2" },
    ]);

    const createdAt = new Date("2026-12-21T13:05:00.000Z");
    const confirmedAt = new Date("2026-12-21T13:06:00.000Z");
    db.uploadedFile.findMany.mockResolvedValue([
      {
        id: "file-1",
        fieldId: "documentos",
        responseId: "resp-1",
        originalName: "Contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        scanStatus: "NAO_VERIFICADO",
        createdAt,
        confirmedAt,
      },
      {
        id: "file-2",
        fieldId: "campo-removido",
        responseId: "resp-2",
        originalName: "Outro.txt",
        mimeType: "text/plain",
        sizeBytes: 10,
        scanStatus: "LIMPO",
        createdAt,
        confirmedAt: null,
      },
    ]);

    db.formVersion.findMany.mockResolvedValue([
      { id: "version-1", definition },
      { id: "version-2", definition: { fields: [{ invalido: true }] } },
    ]);

    const files = await listFilesForMatter({ matterId: "matter-1" });

    expect(files).toEqual([
      {
        id: "file-1",
        fieldId: "documentos",
        fieldLabel: "Documentos",
        originalName: "Contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
        scanStatus: "NAO_VERIFICADO",
        createdAt,
        confirmedAt,
      },
      {
        id: "file-2",
        fieldId: "campo-removido",
        fieldLabel: null,
        originalName: "Outro.txt",
        mimeType: "text/plain",
        sizeBytes: 10,
        scanStatus: "LIMPO",
        createdAt,
        confirmedAt: null,
      },
    ]);

    const fileQuery = db.uploadedFile.findMany.mock.calls[0]?.[0] as {
      where: { responseId: { in: string[] }; status: string };
      select: Record<string, boolean>;
    };
    expect(fileQuery.where).toEqual({
      responseId: { in: ["resp-1", "resp-2"] },
      status: "CONFIRMADO",
    });
    expect(fileQuery.select).not.toHaveProperty("storageKey");
    expect(JSON.stringify(files)).not.toContain("storageKey");
    expect(JSON.stringify(files)).not.toContain(`${"org-1"}/`);
  });
});

describe("server/services/responses — getFileDownloadUrl", () => {
  it("rejeita id inválido e arquivo inexistente, pendente, sem resposta ou infectado", async () => {
    await expect(getFileDownloadUrl({ fileId: "" })).rejects.toBeInstanceOf(
      FileNotFoundError,
    );
    expect(mocks.requireAuthenticatedTenantContext).not.toHaveBeenCalled();

    await expect(
      getFileDownloadUrl({ fileId: "file-1" }),
    ).rejects.toBeInstanceOf(FileNotFoundError);

    const baseFile = {
      id: "file-1",
      storageKey: "org-1/file-1",
      originalName: "Contrato.pdf",
      mimeType: "application/pdf",
      scanStatus: "NAO_VERIFICADO",
      status: "CONFIRMADO",
      responseId: "response-1",
    };

    const invalidFiles = [
      { ...baseFile, status: "PENDENTE" },
      { ...baseFile, responseId: null },
      { ...baseFile, scanStatus: "INFECTADO" },
    ];

    for (const file of invalidFiles) {
      db.uploadedFile.findFirst.mockResolvedValueOnce(file);
      await expect(
        getFileDownloadUrl({ fileId: "file-1" }),
      ).rejects.toBeInstanceOf(FileNotFoundError);
    }

    expect(storage.getDownloadUrl).not.toHaveBeenCalled();
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it("retorna FileUnavailableError quando o storage falha ou não gera URL", async () => {
    db.uploadedFile.findFirst.mockResolvedValue({
      id: "file-1",
      storageKey: "org-1/file-1",
      originalName: "Contrato.pdf",
      mimeType: "application/pdf",
      scanStatus: "NAO_VERIFICADO",
      status: "CONFIRMADO",
      responseId: "response-1",
    });

    storage.getDownloadUrl.mockRejectedValueOnce(new Error("S3 fora"));
    await expect(
      getFileDownloadUrl({ fileId: "file-1" }),
    ).rejects.toBeInstanceOf(FileUnavailableError);

    storage.getDownloadUrl.mockResolvedValueOnce({
      url: "",
      method: "GET",
      expiresAt: new Date(Date.now() + 10_000),
    });
    await expect(
      getFileDownloadUrl({ fileId: "file-1" }),
    ).rejects.toBeInstanceOf(FileUnavailableError);

    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it("gera URL assinada com no máximo 60s e audita file.downloaded sem nome/PII", async () => {
    db.uploadedFile.findFirst.mockResolvedValue({
      id: "file-1",
      storageKey: "org-1/file-1",
      originalName: "Contrato sigiloso.pdf",
      mimeType: "application/pdf",
      scanStatus: "NAO_VERIFICADO",
      status: "CONFIRMADO",
      responseId: "response-1",
    });
    const before = Date.now();
    storage.getDownloadUrl.mockResolvedValueOnce({
      url: "https://storage.exemplo.com/assinado?expires=900",
      method: "GET",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const result = await getFileDownloadUrl({ fileId: "file-1" });
    const after = Date.now();

    expect(result).toMatchObject({
      fileId: "file-1",
      url: "https://storage.exemplo.com/assinado?expires=900",
      fileName: "Contrato sigiloso.pdf",
      mimeType: "application/pdf",
      scanStatus: "NAO_VERIFICADO",
    });
    expect(result.expiresAt.getTime()).toBeLessThanOrEqual(
      after + DOWNLOAD_URL_MAX_TTL_SECONDS * 1000 + 5,
    );
    expect(result.expiresAt.getTime()).toBeGreaterThan(before);

    expect(storage.getDownloadUrl).toHaveBeenCalledWith({
      storageKey: "org-1/file-1",
      expiresInSeconds: 60,
      fileName: "Contrato sigiloso.pdf",
    });
    expect(mocks.recordAudit).toHaveBeenCalledWith({
      entityType: "file",
      entityId: "file-1",
      action: "file.downloaded",
      changedFields: [],
    });
    const serializedAudit = JSON.stringify(mocks.recordAudit.mock.calls[0]);
    expect(serializedAudit).not.toContain("Contrato sigiloso.pdf");
    expect(serializedAudit).not.toContain("org-1/file-1");
    expect(serializedAudit).not.toContain("Contrato");
  });
});
