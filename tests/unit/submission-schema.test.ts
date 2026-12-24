import { describe, expect, it } from "vitest";
import {
  confirmUploadSchema,
  fileDownloadSchema,
  matterFilesQuerySchema,
  purgePendingUploadsSchema,
  responseQuerySchema,
  startUploadSchema,
  submitResponseSchema,
} from "@/lib/schemas/submission";
import { UPLOAD_MAX_FILE_SIZE_BYTES } from "@/lib/storage/types";

describe("lib/schemas/submission — startUploadSchema", () => {
  it("aceita upload permitido no limite exato", () => {
    const parsed = startUploadSchema.parse({
      fieldId: " documentos ",
      originalName: "../../pasta/Contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES,
    });

    expect(parsed.fieldId).toBe("documentos");
    expect(parsed.originalName).toBe("../../pasta/Contrato.pdf");
    expect(parsed.mimeType).toBe("application/pdf");
  });

  it("rejeita extensão, MIME, tamanho e estruturas inválidas", () => {
    const base = {
      fieldId: "documentos",
      originalName: "arquivo.pdf",
      mimeType: "application/pdf",
      sizeBytes: 100,
    };

    const invalid = [
      {
        ...base,
        originalName: "script.exe",
        mimeType: "application/octet-stream",
      },
      { ...base, mimeType: "image/png" },
      { ...base, originalName: "sem-extensao" },
      { ...base, sizeBytes: 0 },
      { ...base, sizeBytes: -1 },
      { ...base, sizeBytes: 1.5 },
      { ...base, sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES + 1 },
      { ...base, sizeBytes: "100" },
      { ...base, fieldId: "   " },
      { ...base, originalName: "   " },
      { ...base, mimeType: "" },
      { ...base, extra: true },
      {
        fieldId: "documentos",
        originalName: "arquivo.pdf",
        mimeType: "application/pdf",
      },
    ];

    for (const attempt of invalid) {
      expect(startUploadSchema.safeParse(attempt).success).toBe(false);
    }
  });
});

describe("lib/schemas/submission — demais schemas", () => {
  it("valida confirmação, download e consultas", () => {
    expect(confirmUploadSchema.parse({ fileId: " file-1 " })).toEqual({
      fileId: "file-1",
    });
    expect(confirmUploadSchema.safeParse({ fileId: "" }).success).toBe(false);
    expect(
      confirmUploadSchema.safeParse({ fileId: "file-1", extra: 1 }).success,
    ).toBe(false);

    expect(fileDownloadSchema.parse({ fileId: "file-1" })).toEqual({
      fileId: "file-1",
    });
    expect(fileDownloadSchema.safeParse({ fileId: "  " }).success).toBe(false);

    expect(matterFilesQuerySchema.parse({ matterId: "matter-1" })).toEqual({
      matterId: "matter-1",
    });
    expect(matterFilesQuerySchema.safeParse({ matterId: "" }).success).toBe(
      false,
    );
    expect(responseQuerySchema.parse({ matterId: "matter-1" })).toEqual({
      matterId: "matter-1",
    });
    expect(
      responseQuerySchema.safeParse({ matterId: "matter-1", extra: 1 }).success,
    ).toBe(false);
  });

  it("valida respostas e chave de idempotência", () => {
    const parsed = submitResponseSchema.parse({
      submissionKey: " chave-de-idempotencia-123456 ",
      answers: { nome: "Maria", opcoes: ["a"], arquivo: ["file-1"] },
    });
    expect(parsed.submissionKey).toBe("chave-de-idempotencia-123456");

    const invalid = [
      { submissionKey: "curta", answers: {} },
      { submissionKey: "a".repeat(201), answers: {} },
      { submissionKey: "chave-de-idempotencia-123456", answers: [] },
      { submissionKey: "chave-de-idempotencia-123456", answers: "texto" },
      {
        submissionKey: "chave-de-idempotencia-123456",
        answers: {},
        extra: true,
      },
    ];
    for (const attempt of invalid) {
      expect(submitResponseSchema.safeParse(attempt).success).toBe(false);
    }
  });

  it("aplica padrão de expurgo de 24h e valida limites", () => {
    expect(purgePendingUploadsSchema.parse({})).toMatchObject({
      olderThanHours: 24,
    });

    const now = new Date("2026-12-21T12:00:00.000Z");
    expect(
      purgePendingUploadsSchema.parse({ olderThanHours: 48, now }),
    ).toEqual({ olderThanHours: 48, now });

    for (const olderThanHours of [0, -1, 1.5, 24 * 365 + 1]) {
      expect(
        purgePendingUploadsSchema.safeParse({ olderThanHours }).success,
      ).toBe(false);
    }
    expect(
      purgePendingUploadsSchema.safeParse({ now: "2026-12-21" }).success,
    ).toBe(false);
    expect(purgePendingUploadsSchema.safeParse({ extra: true }).success).toBe(
      false,
    );
  });
});
