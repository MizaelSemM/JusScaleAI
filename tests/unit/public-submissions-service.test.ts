import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  InvalidSubmissionError,
  PublicRateLimitError,
  PublicSubmissionUnavailableError,
  UploadFailedError,
} from "@/server/errors";
import { hashSubmissionKey } from "@/lib/submission-key";
import {
  DOWNLOAD_URL_MAX_TTL_SECONDS,
  UPLOAD_MAX_FILE_SIZE_BYTES,
  UPLOAD_MAX_FILES_PER_SUBMISSION,
  UPLOAD_MAX_SUBMISSION_SIZE_BYTES,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/storage/types";

const mocks = vi.hoisted(() => ({
  withResolvedPublicLink: vi.fn(),
  consumePublicActionRateLimit: vi.fn(),
  findExpiredPendingUploads: vi.fn(),
  findOrphanConfirmedUploads: vi.fn(),
  tenantDb: vi.fn(),
  runWithPublicTenant: vi.fn(),
  getFileStorage: vi.fn(),
  scanFile: vi.fn(),
  recordPublicAudit: vi.fn(),
}));

vi.mock("@/server/services/public-links", () => ({
  withResolvedPublicLink: mocks.withResolvedPublicLink,
  consumePublicActionRateLimit: mocks.consumePublicActionRateLimit,
  findExpiredPendingUploads: mocks.findExpiredPendingUploads,
  findOrphanConfirmedUploads: mocks.findOrphanConfirmedUploads,
}));
vi.mock("@/lib/tenant-prisma", () => ({ tenantDb: mocks.tenantDb }));
vi.mock("@/lib/tenant-context", () => ({
  runWithPublicTenant: mocks.runWithPublicTenant,
}));
vi.mock("@/lib/storage", () => ({
  getFileStorage: mocks.getFileStorage,
}));
vi.mock("@/lib/storage/scan", () => ({ scanFile: mocks.scanFile }));
vi.mock("@/server/services/audit", () => ({
  recordPublicAudit: mocks.recordPublicAudit,
}));

import {
  confirmUpload,
  purgeExpiredPendingUploads,
  startUpload,
  submitResponse,
} from "@/server/services/public-submissions";

const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\nconteudo");
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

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
    {
      id: "documentos",
      type: "ARQUIVO",
      label: "Documentos",
      helpText: null,
      required: true,
      order: 1,
    },
    {
      id: "extras",
      type: "ARQUIVO",
      label: "Extras",
      helpText: null,
      required: false,
      order: 2,
    },
  ],
};

let resolved: {
  linkId: string;
  organizationId: string;
  matterId: string;
  formVersionId: string;
  organizationName: string;
  formName: string;
  formDescription: string | null;
  definition: typeof definition;
  submittedAt: Date | null;
};

const storage = {
  createUploadTarget: vi.fn(),
  head: vi.fn(),
  read: vi.fn(),
  getDownloadUrl: vi.fn(),
  delete: vi.fn(),
};

const tx = {
  formResponse: { create: vi.fn() },
  uploadedFile: { updateMany: vi.fn() },
};

const db = {
  $transaction: vi.fn(),
  uploadedFile: {
    count: vi.fn(),
    aggregate: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  formResponse: {
    findFirst: vi.fn(),
  },
};

function fileRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: "file-1",
    organizationId: "org-1",
    collectionLinkId: "link-1",
    fieldId: "documentos",
    storageKey: "org-1/file-1",
    originalName: "documento.pdf",
    mimeType: "application/pdf",
    sizeBytes: PDF_BYTES.byteLength,
    status: "PENDENTE",
    scanStatus: "NAO_VERIFICADO",
    createdAt: new Date("2026-12-21T12:00:00.000Z"),
    confirmedAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();

  resolved = {
    linkId: "link-1",
    organizationId: "org-1",
    matterId: "matter-1",
    formVersionId: "version-1",
    organizationName: "Escritório",
    formName: "Coleta",
    formDescription: null,
    definition,
    submittedAt: null,
  };

  mocks.withResolvedPublicLink.mockImplementation(
    async (
      _token: string,
      _options: unknown,
      handler: (value: typeof resolved) => unknown,
    ) => handler(resolved),
  );
  mocks.tenantDb.mockReturnValue(db);
  mocks.runWithPublicTenant.mockImplementation(
    (_organizationId: string, callback: () => unknown) => callback(),
  );
  mocks.getFileStorage.mockReturnValue(storage);
  mocks.scanFile.mockResolvedValue("NAO_VERIFICADO");
  mocks.recordPublicAudit.mockResolvedValue({ id: "audit-1" });
  mocks.consumePublicActionRateLimit.mockResolvedValue(undefined);
  mocks.findExpiredPendingUploads.mockResolvedValue([]);
  mocks.findOrphanConfirmedUploads.mockResolvedValue([]);

  storage.createUploadTarget.mockResolvedValue({
    url: "https://storage.exemplo.com/upload?signature=abc",
    method: "PUT",
    headers: { "Content-Type": "application/pdf" },
    expiresAt: new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000),
  });
  storage.head.mockResolvedValue({
    sizeBytes: PDF_BYTES.byteLength,
    contentType: "application/pdf",
  });
  storage.read.mockResolvedValue(PDF_BYTES);
  storage.delete.mockResolvedValue(undefined);

  db.$transaction.mockImplementation(
    async (callback: (client: typeof tx) => unknown) => callback(tx),
  );
  db.uploadedFile.count.mockResolvedValue(0);
  db.uploadedFile.aggregate.mockResolvedValue({ _sum: { sizeBytes: null } });
  db.uploadedFile.create.mockImplementation(
    async (args: { data: Record<string, unknown> }) => args.data,
  );
  db.uploadedFile.deleteMany.mockResolvedValue({ count: 1 });
  db.uploadedFile.findFirst.mockResolvedValue(null);
  db.uploadedFile.findMany.mockResolvedValue([]);
  db.uploadedFile.update.mockResolvedValue(fileRecord());
  db.uploadedFile.updateMany.mockResolvedValue({ count: 1 });
  db.formResponse.findFirst.mockResolvedValue(null);
  tx.formResponse.create.mockResolvedValue({ id: "response-1" });
  tx.uploadedFile.updateMany.mockResolvedValue({ count: 1 });
});

describe("server/services/public-submissions — startUpload", () => {
  it("rejeita entrada inválida antes de resolver o link", async () => {
    await expect(
      startUpload("token", {
        fieldId: "documentos",
        originalName: "script.exe",
        mimeType: "application/octet-stream",
        sizeBytes: 10,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    expect(mocks.withResolvedPublicLink).not.toHaveBeenCalled();
  });

  it("retorna erro genérico quando o link não está disponível", async () => {
    mocks.withResolvedPublicLink.mockResolvedValueOnce(null);

    await expect(
      startUpload("token", {
        fieldId: "documentos",
        originalName: "arquivo.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_BYTES.byteLength,
      }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
    expect(mocks.withResolvedPublicLink).toHaveBeenCalledWith(
      "token",
      { allowSubmitted: false, recordAccess: false, ip: undefined },
      expect.any(Function),
    );
  });

  it("exige campo ARQUIVO existente na versão publicada", async () => {
    await expect(
      startUpload("token", {
        fieldId: "nome",
        originalName: "arquivo.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_BYTES.byteLength,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    await expect(
      startUpload("token", {
        fieldId: "campo-inexistente",
        originalName: "arquivo.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_BYTES.byteLength,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    expect(db.uploadedFile.count).not.toHaveBeenCalled();
  });

  it("aplica limites por campo, por link e total de bytes", async () => {
    const input = {
      fieldId: "documentos",
      originalName: "arquivo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 100,
    };

    db.uploadedFile.count.mockResolvedValueOnce(5);
    await expect(startUpload("token", input)).rejects.toBeInstanceOf(
      InvalidSubmissionError,
    );

    db.uploadedFile.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(UPLOAD_MAX_FILES_PER_SUBMISSION);
    await expect(startUpload("token", input)).rejects.toBeInstanceOf(
      InvalidSubmissionError,
    );

    db.uploadedFile.count.mockResolvedValue(0);
    db.uploadedFile.aggregate.mockResolvedValueOnce({
      _sum: { sizeBytes: UPLOAD_MAX_SUBMISSION_SIZE_BYTES - 50 },
    });
    await expect(startUpload("token", input)).rejects.toBeInstanceOf(
      InvalidSubmissionError,
    );

    expect(storage.createUploadTarget).not.toHaveBeenCalled();
  });

  it("pré-registra UploadedFile PENDENTE com storageKey gerada no servidor e nome sanitizado", async () => {
    const result = await startUpload("token", {
      fieldId: "documentos",
      originalName: "C:\\Users\\cliente\\..\\Meu\u0000 Contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });

    expect(result.fileId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(result.upload).toMatchObject({
      url: "https://storage.exemplo.com/upload?signature=abc",
      method: "PUT",
      headers: { "Content-Type": "application/pdf" },
    });

    const createArgs = db.uploadedFile.create.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(createArgs.data).toMatchObject({
      id: result.fileId,
      collectionLinkId: "link-1",
      fieldId: "documentos",
      storageKey: `org-1/${result.fileId}`,
      originalName: "Meu Contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
      status: "PENDENTE",
      scanStatus: "NAO_VERIFICADO",
    });
    expect(createArgs.data.originalName).not.toContain("\u0000");
    expect(createArgs.data.storageKey).not.toContain("Contrato");

    expect(storage.createUploadTarget).toHaveBeenCalledWith({
      storageKey: `org-1/${result.fileId}`,
      contentType: "application/pdf",
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
  });

  it("limpa o pré-registro e retorna UploadFailedError quando o storage falha", async () => {
    storage.createUploadTarget.mockRejectedValueOnce(new Error("S3 fora"));

    await expect(
      startUpload("token", {
        fieldId: "documentos",
        originalName: "arquivo.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_BYTES.byteLength,
      }),
    ).rejects.toBeInstanceOf(UploadFailedError);

    const createdId = (
      db.uploadedFile.create.mock.calls[0]?.[0] as {
        data: { id: string };
      }
    ).data.id;
    expect(db.uploadedFile.deleteMany).toHaveBeenCalledWith({
      where: { id: createdId, status: "PENDENTE" },
    });
  });

  it("propaga contexto de IP ao rate limit e à resolução sem persistir IP", async () => {
    await startUpload(
      "token",
      {
        fieldId: "documentos",
        originalName: "arquivo.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF_BYTES.byteLength,
      },
      { ip: "198.51.100.10" },
    );

    expect(mocks.consumePublicActionRateLimit).toHaveBeenCalledWith(
      "upload_start",
      "198.51.100.10",
    );
    expect(mocks.withResolvedPublicLink).toHaveBeenCalledWith(
      "token",
      {
        allowSubmitted: false,
        recordAccess: false,
        ip: "198.51.100.10",
      },
      expect.any(Function),
    );
  });

  it("consome rate limit antes de validar entrada e propaga PublicRateLimitError", async () => {
    mocks.consumePublicActionRateLimit.mockRejectedValueOnce(
      new PublicRateLimitError(30),
    );

    await expect(
      startUpload("token", { originalName: "invalido.exe" }),
    ).rejects.toBeInstanceOf(PublicRateLimitError);
    expect(mocks.withResolvedPublicLink).not.toHaveBeenCalled();
  });
});

describe("server/services/public-submissions — confirmUpload", () => {
  it("rejeita entrada inválida e link indisponível", async () => {
    await expect(confirmUpload("token", { fileId: "" })).rejects.toBeInstanceOf(
      InvalidSubmissionError,
    );
    expect(mocks.withResolvedPublicLink).not.toHaveBeenCalled();

    mocks.withResolvedPublicLink.mockResolvedValueOnce(null);
    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
  });

  it("rejeita arquivo inexistente/de outro link e é idempotente para já confirmado", async () => {
    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
    expect(storage.head).not.toHaveBeenCalled();

    db.uploadedFile.findFirst.mockResolvedValueOnce(
      fileRecord({ status: "CONFIRMADO", scanStatus: "LIMPO" }),
    );
    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).resolves.toMatchObject({
      fileId: "file-1",
      originalName: "documento.pdf",
      scanStatus: "LIMPO",
    });
    expect(storage.head).not.toHaveBeenCalled();
    expect(db.uploadedFile.updateMany).not.toHaveBeenCalled();
  });

  it("confere existência, tamanho real, content-type, total e magic bytes", async () => {
    db.uploadedFile.findFirst.mockResolvedValue(fileRecord());
    const action = () => confirmUpload("token", { fileId: "file-1" });

    storage.head.mockResolvedValueOnce(null);
    await expect(action()).rejects.toBeInstanceOf(InvalidSubmissionError);

    storage.head.mockResolvedValueOnce({
      sizeBytes: 0,
      contentType: "application/pdf",
    });
    await expect(action()).rejects.toBeInstanceOf(InvalidSubmissionError);

    storage.head.mockResolvedValueOnce({
      sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES + 1,
      contentType: "application/pdf",
    });
    await expect(action()).rejects.toBeInstanceOf(InvalidSubmissionError);

    storage.head.mockResolvedValueOnce({
      sizeBytes: PDF_BYTES.byteLength,
      contentType: "application/octet-stream",
    });
    await expect(action()).rejects.toBeInstanceOf(InvalidSubmissionError);

    db.uploadedFile.aggregate.mockResolvedValueOnce({
      _sum: { sizeBytes: UPLOAD_MAX_SUBMISSION_SIZE_BYTES },
    });
    await expect(action()).rejects.toBeInstanceOf(InvalidSubmissionError);

    storage.read.mockResolvedValueOnce(PNG_BYTES);
    await expect(action()).rejects.toBeInstanceOf(InvalidSubmissionError);

    storage.head.mockRejectedValueOnce(new Error("timeout S3"));
    await expect(action()).rejects.toBeInstanceOf(UploadFailedError);

    expect(db.uploadedFile.updateMany).not.toHaveBeenCalled();
  });

  it("executa scanFile, marca CONFIRMADO com tamanho real e retorna metadados", async () => {
    db.uploadedFile.findFirst.mockResolvedValue(fileRecord());
    storage.head.mockResolvedValue({
      sizeBytes: PDF_BYTES.byteLength,
      contentType: "application/pdf",
    });
    storage.read.mockResolvedValue(PDF_BYTES);
    mocks.scanFile.mockResolvedValueOnce("LIMPO");

    const result = await confirmUpload("token", { fileId: "file-1" });

    expect(result).toEqual({
      fileId: "file-1",
      originalName: "documento.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
      scanStatus: "LIMPO",
    });
    expect(mocks.scanFile).toHaveBeenCalledWith({
      storageKey: "org-1/file-1",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });
    expect(db.uploadedFile.updateMany).toHaveBeenCalledWith({
      where: { id: "file-1", status: "PENDENTE" },
      data: {
        status: "CONFIRMADO",
        scanStatus: "LIMPO",
        sizeBytes: PDF_BYTES.byteLength,
        confirmedAt: expect.any(Date),
      },
    });
  });

  it("bloqueia e remove objeto quando o scanner retorna INFECTADO", async () => {
    db.uploadedFile.findFirst.mockResolvedValue(fileRecord());
    mocks.scanFile.mockResolvedValueOnce("INFECTADO");

    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    expect(db.uploadedFile.update).toHaveBeenCalledWith({
      where: { id: "file-1" },
      data: {
        scanStatus: "INFECTADO",
        sizeBytes: PDF_BYTES.byteLength,
      },
    });
    expect(storage.delete).toHaveBeenCalledWith("org-1/file-1");
    expect(db.uploadedFile.updateMany).not.toHaveBeenCalled();
  });

  it("trata corrida de confirmação concorrente sem duplicar", async () => {
    db.uploadedFile.findFirst
      .mockResolvedValueOnce(fileRecord())
      .mockResolvedValueOnce(
        fileRecord({ status: "CONFIRMADO", scanStatus: "NAO_VERIFICADO" }),
      );
    db.uploadedFile.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).resolves.toMatchObject({
      fileId: "file-1",
      scanStatus: "NAO_VERIFICADO",
    });

    db.uploadedFile.findFirst
      .mockResolvedValueOnce(fileRecord())
      .mockResolvedValueOnce(fileRecord({ status: "PENDENTE" }));
    db.uploadedFile.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
  });

  it("consome rate limit de confirmação antes de validar", async () => {
    mocks.consumePublicActionRateLimit.mockRejectedValueOnce(
      new PublicRateLimitError(20),
    );
    await expect(
      confirmUpload("token", { fileId: "file-1" }),
    ).rejects.toBeInstanceOf(PublicRateLimitError);
    expect(mocks.consumePublicActionRateLimit).toHaveBeenCalledWith(
      "upload_confirm",
      undefined,
    );
  });
});

describe("server/services/public-submissions — submitResponse", () => {
  const submissionKey = "chave-de-idempotencia-123456";

  it("consome rate limit de envio antes de validar a entrada", async () => {
    mocks.consumePublicActionRateLimit.mockRejectedValueOnce(
      new PublicRateLimitError(60),
    );
    await expect(
      submitResponse("token", { submissionKey: "invalida" }),
    ).rejects.toBeInstanceOf(PublicRateLimitError);
    expect(mocks.consumePublicActionRateLimit).toHaveBeenCalledWith(
      "submit",
      undefined,
    );
    expect(mocks.withResolvedPublicLink).not.toHaveBeenCalled();
  });

  it("rejeita payload inválido e link indisponível", async () => {
    await expect(
      submitResponse("token", { submissionKey: "curta", answers: {} }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
    expect(mocks.withResolvedPublicLink).not.toHaveBeenCalled();

    mocks.withResolvedPublicLink.mockResolvedValueOnce(null);
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
  });

  it("é idempotente pela submissionKey e rejeita nova chave para link concluído", async () => {
    const submittedAt = new Date("2026-12-21T13:00:00.000Z");
    db.formResponse.findFirst.mockResolvedValue({
      id: "response-1",
      submittedAt,
      submissionKeyHash: hashSubmissionKey(submissionKey),
    });

    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).resolves.toEqual({ responseId: "response-1", submittedAt });

    expect(db.$transaction).not.toHaveBeenCalled();
    expect(mocks.recordPublicAudit).not.toHaveBeenCalled();
    expect(mocks.withResolvedPublicLink).toHaveBeenCalledWith(
      "token",
      { allowSubmitted: true, recordAccess: false, ip: undefined },
      expect.any(Function),
    );

    await expect(
      submitResponse("token", {
        submissionKey: "outra-chave-de-idempotencia-12345",
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
  });

  it("rejeita respostas inválidas no schema gerado da FormVersion", async () => {
    const attempts = [
      { nome: "Maria" },
      { nome: "Maria", documentos: [] },
      { nome: "Maria", documentos: "file-1" },
      { nome: "Maria", documentos: ["file-1"], desconhecido: "x" },
    ];

    for (const answers of attempts) {
      await expect(
        submitResponse("token", { submissionKey, answers }),
      ).rejects.toBeInstanceOf(InvalidSubmissionError);
    }

    expect(db.uploadedFile.findMany).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("valida arquivos referenciados: vínculo, campo, status e limites", async () => {
    const validFile = fileRecord({
      id: "file-1",
      fieldId: "documentos",
      status: "CONFIRMADO",
    });

    // Arquivo inexistente/quantidade divergente.
    db.uploadedFile.findMany.mockResolvedValueOnce([]);
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Arquivo em campo diferente do referenciado.
    db.uploadedFile.findMany.mockResolvedValueOnce([
      { ...validFile, fieldId: "extras" },
    ]);
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Arquivo ainda PENDENTE.
    db.uploadedFile.findMany.mockResolvedValueOnce([
      { ...validFile, status: "PENDENTE" },
    ]);
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Arquivo marcado como infectado.
    db.uploadedFile.findMany.mockResolvedValueOnce([
      { ...validFile, scanStatus: "INFECTADO" },
    ]);
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Mesmo arquivo referenciado em dois campos.
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: {
          nome: "Maria",
          documentos: ["file-1"],
          extras: ["file-1"],
        },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Total de bytes dos arquivos acima de 50 MB.
    resolved.definition = {
      fields: [
        {
          id: "nome",
          type: "TEXTO_CURTO",
          label: "Nome",
          helpText: null,
          required: true,
          order: 0,
        },
        {
          id: "documentos",
          type: "ARQUIVO",
          label: "Documentos",
          helpText: null,
          required: true,
          order: 1,
        },
        {
          id: "extras",
          type: "ARQUIVO",
          label: "Extras",
          helpText: null,
          required: false,
          order: 2,
        },
      ],
    } as typeof definition;
    const bigFiles = [
      ...Array.from({ length: 5 }, (_, index) =>
        fileRecord({
          id: `doc-${index}`,
          fieldId: "documentos",
          status: "CONFIRMADO",
          sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES,
        }),
      ),
      fileRecord({
        id: "extra-0",
        fieldId: "extras",
        status: "CONFIRMADO",
        sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES,
      }),
    ];
    db.uploadedFile.findMany.mockResolvedValueOnce(bigFiles);
    await expect(
      submitResponse("token", {
        submissionKey,
        answers: {
          nome: "Maria",
          documentos: bigFiles.slice(0, 5).map((file) => file.id),
          extras: ["extra-0"],
        },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("rejeita mais de 20 arquivos no total antes de consultar o banco", async () => {
    resolved.definition = {
      fields: [
        {
          id: "nome",
          type: "TEXTO_CURTO",
          label: "Nome",
          helpText: null,
          required: true,
          order: 0,
        },
        ...[1, 2, 3, 4, 5].map((index) => ({
          id: `arq-${index}`,
          type: "ARQUIVO" as const,
          label: `Arquivos ${index}`,
          helpText: null,
          required: true,
          order: index,
        })),
      ],
    } as unknown as typeof definition;

    const answers: Record<string, unknown> = { nome: "Maria" };
    for (let fieldIndex = 1; fieldIndex <= 5; fieldIndex += 1) {
      answers[`arq-${fieldIndex}`] = Array.from(
        { length: 5 },
        (_, fileIndex) => `file-${fieldIndex}-${fileIndex}`,
      );
    }

    await expect(
      submitResponse("token", { submissionKey, answers }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
    expect(db.uploadedFile.findMany).not.toHaveBeenCalled();
    expect(UPLOAD_MAX_FILES_PER_SUBMISSION).toBe(20);
  });

  it("cria resposta, vincula arquivos e audita sem PII na mesma transação", async () => {
    const file = fileRecord({
      id: "file-1",
      fieldId: "documentos",
      status: "CONFIRMADO",
    });
    db.uploadedFile.findMany.mockResolvedValueOnce([file]);

    const result = await submitResponse("token", {
      submissionKey,
      answers: {
        nome: "  Maria da Silva  ",
        documentos: ["file-1"],
      },
    });

    expect(result.responseId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(result.submittedAt).toBeInstanceOf(Date);

    const createArgs = tx.formResponse.create.mock.calls[0]?.[0] as {
      data: Record<string, unknown>;
    };
    expect(createArgs.data).toMatchObject({
      id: result.responseId,
      collectionLinkId: "link-1",
      matterId: "matter-1",
      formVersionId: "version-1",
      answers: { nome: "Maria da Silva", documentos: ["file-1"] },
      submittedAt: result.submittedAt,
      submissionKeyHash: hashSubmissionKey(submissionKey),
    });
    expect(JSON.stringify(createArgs)).not.toContain(submissionKey);

    expect(tx.uploadedFile.updateMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["file-1"] },
        collectionLinkId: "link-1",
        status: "CONFIRMADO",
      },
      data: { responseId: result.responseId },
    });

    expect(mocks.recordPublicAudit).toHaveBeenCalledWith(
      {
        entityType: "submission",
        entityId: result.responseId,
        action: "submission.received",
        changedFields: [],
      },
      tx,
    );
    const serializedAudit = JSON.stringify(
      mocks.recordPublicAudit.mock.calls[0],
    );
    expect(serializedAudit).not.toContain("Maria");
    expect(serializedAudit).not.toContain("documento.pdf");
    expect(serializedAudit).not.toContain(submissionKey);
  });

  it("trata P2002 de envio concorrente com idempotência", async () => {
    const submittedAt = new Date("2026-12-21T13:00:00.000Z");
    db.formResponse.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "response-raced",
        submittedAt,
        submissionKeyHash: hashSubmissionKey(submissionKey),
      });
    db.uploadedFile.findMany.mockResolvedValueOnce([
      fileRecord({ status: "CONFIRMADO" }),
    ]);
    tx.formResponse.create.mockRejectedValueOnce({ code: "P2002" });

    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).resolves.toEqual({ responseId: "response-raced", submittedAt });

    // Chave concorrente divergente retorna indisponível.
    db.formResponse.findFirst.mockReset();
    db.formResponse.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "response-raced",
        submittedAt,
        submissionKeyHash: hashSubmissionKey("outra-chave-diferente-12345"),
      });
    db.uploadedFile.findMany.mockResolvedValueOnce([
      fileRecord({ status: "CONFIRMADO" }),
    ]);
    tx.formResponse.create.mockRejectedValueOnce({ code: "P2002" });

    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
  });

  it("repropaga erros inesperados do banco", async () => {
    db.uploadedFile.findMany.mockResolvedValueOnce([
      fileRecord({ status: "CONFIRMADO" }),
    ]);
    tx.formResponse.create.mockRejectedValueOnce(new Error("conexão caiu"));

    await expect(
      submitResponse("token", {
        submissionKey,
        answers: { nome: "Maria", documentos: ["file-1"] },
      }),
    ).rejects.toThrow("conexão caiu");
  });
});

describe("server/services/public-submissions — purgeExpiredPendingUploads", () => {
  it("remove somente candidatos PENDENTES antigos e depois apaga o objeto", async () => {
    const fixedNow = new Date("2026-12-21T12:00:00.000Z");
    mocks.findExpiredPendingUploads.mockResolvedValueOnce([
      { id: "file-1", organizationId: "org-1", storageKey: "org-1/file-1" },
      { id: "file-2", organizationId: "org-2", storageKey: "org-2/file-2" },
    ]);
    db.uploadedFile.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const result = await purgeExpiredPendingUploads({
      olderThanHours: 24,
      now: fixedNow,
    });

    expect(result).toEqual({ deleted: 1, failed: 0 });
    expect(mocks.findExpiredPendingUploads).toHaveBeenCalledWith(
      new Date("2026-12-20T12:00:00.000Z"),
    );
    expect(mocks.runWithPublicTenant).toHaveBeenCalledWith(
      "org-1",
      expect.any(Function),
    );
    expect(mocks.runWithPublicTenant).toHaveBeenCalledWith(
      "org-2",
      expect.any(Function),
    );
    expect(db.uploadedFile.deleteMany).toHaveBeenNthCalledWith(1, {
      where: {
        id: "file-1",
        status: "PENDENTE",
        createdAt: { lt: new Date("2026-12-20T12:00:00.000Z") },
      },
    });
    expect(storage.delete).toHaveBeenCalledTimes(1);
    expect(storage.delete).toHaveBeenCalledWith("org-1/file-1");
    // storage não é chamado para o registro que não foi removido.
    expect(storage.delete).not.toHaveBeenCalledWith("org-2/file-2");
  });

  it("remove uploads CONFIRMADOS órfãos de links indisponíveis com guarda de corrida", async () => {
    const fixedNow = new Date("2026-12-21T12:00:00.000Z");
    mocks.findOrphanConfirmedUploads.mockResolvedValueOnce([
      { id: "file-9", organizationId: "org-1", storageKey: "org-1/file-9" },
    ]);
    db.uploadedFile.deleteMany.mockResolvedValueOnce({ count: 1 });

    const result = await purgeExpiredPendingUploads({ now: fixedNow });

    expect(result).toEqual({ deleted: 1, failed: 0 });
    expect(mocks.findOrphanConfirmedUploads).toHaveBeenCalledWith(fixedNow);
    expect(db.uploadedFile.deleteMany).toHaveBeenCalledWith({
      where: {
        id: "file-9",
        status: "CONFIRMADO",
        responseId: null,
      },
    });
    expect(storage.delete).toHaveBeenCalledWith("org-1/file-9");

    // Se um envio vincular o arquivo concorrentemente, o delete condicional
    // não remove nada e o objeto no storage é preservado.
    mocks.findOrphanConfirmedUploads.mockResolvedValueOnce([
      { id: "file-10", organizationId: "org-1", storageKey: "org-1/file-10" },
    ]);
    db.uploadedFile.deleteMany.mockResolvedValueOnce({ count: 0 });
    storage.delete.mockClear();

    await expect(
      purgeExpiredPendingUploads({ now: fixedNow }),
    ).resolves.toEqual({ deleted: 0, failed: 0 });
    expect(storage.delete).not.toHaveBeenCalledWith("org-1/file-10");
  });

  it("conta falhas ao apagar objeto sem impedir o restante", async () => {
    mocks.findExpiredPendingUploads.mockResolvedValueOnce([
      { id: "file-1", organizationId: "org-1", storageKey: "org-1/file-1" },
    ]);
    db.uploadedFile.deleteMany.mockResolvedValueOnce({ count: 1 });
    storage.delete.mockRejectedValueOnce(new Error("S3 fora"));

    await expect(purgeExpiredPendingUploads()).resolves.toEqual({
      deleted: 1,
      failed: 1,
    });
  });

  it("usa 24h como padrão quando chamado sem argumentos", async () => {
    const before = Date.now();
    await purgeExpiredPendingUploads();
    const after = Date.now();

    const cutoff = mocks.findExpiredPendingUploads.mock.calls[0]?.[0] as Date;
    const expectedMin = before - 24 * 60 * 60 * 1000;
    const expectedMax = after - 24 * 60 * 60 * 1000;
    expect(cutoff.getTime()).toBeGreaterThanOrEqual(expectedMin - 1);
    expect(cutoff.getTime()).toBeLessThanOrEqual(expectedMax + 1);
    expect(DOWNLOAD_URL_MAX_TTL_SECONDS).toBe(60);
  });
});
