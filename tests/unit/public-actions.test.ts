import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  InvalidSubmissionError,
  PublicRateLimitError,
  PublicSubmissionUnavailableError,
  UploadFailedError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  startUpload: vi.fn(),
  confirmUpload: vi.fn(),
  submitResponse: vi.fn(),
  getRequestIp: vi.fn(),
}));

vi.mock("@/server/services/public-submissions", () => ({
  startUpload: mocks.startUpload,
  confirmUpload: mocks.confirmUpload,
  submitResponse: mocks.submitResponse,
}));
vi.mock("@/lib/request-ip", () => ({
  getRequestIp: mocks.getRequestIp,
}));

import {
  confirmUploadAction,
  startUploadAction,
  submitResponseAction,
} from "@/app/c/[token]/actions";

const UNAVAILABLE_MESSAGE =
  "Este link de coleta não está mais disponível. Solicite um novo link ao escritório responsável.";
const RATE_LIMITED_MESSAGE =
  "Muitas tentativas. Aguarde um instante e tente novamente.";
const GENERIC_ERROR_MESSAGE =
  "Não foi possível concluir o envio. Verifique os dados e tente novamente.";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getRequestIp.mockResolvedValue("203.0.113.10");
});

describe("Server Actions públicas /c/[token]", () => {
  it("devolve dados serializáveis no sucesso de upload e confirmação", async () => {
    const expiresAt = new Date("2026-12-21T12:05:00.000Z");
    mocks.startUpload.mockResolvedValueOnce({
      fileId: "file-1",
      upload: {
        url: "https://storage.exemplo.com/upload?assinatura=abc",
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        expiresAt,
      },
    });

    await expect(
      startUploadAction("token-secreto", {
        fieldId: "documentos",
        originalName: "Contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
      }),
    ).resolves.toEqual({
      ok: true,
      fileId: "file-1",
      upload: {
        url: "https://storage.exemplo.com/upload?assinatura=abc",
        method: "PUT",
        headers: { "Content-Type": "application/pdf" },
        expiresAt: expiresAt.toISOString(),
      },
    });
    expect(mocks.startUpload).toHaveBeenCalledWith(
      "token-secreto",
      {
        fieldId: "documentos",
        originalName: "Contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
      },
      { ip: "203.0.113.10" },
    );

    mocks.confirmUpload.mockResolvedValueOnce({
      fileId: "file-1",
      originalName: "Contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: 100,
      scanStatus: "NAO_VERIFICADO",
    });
    await expect(
      confirmUploadAction("token-secreto", { fileId: "file-1" }),
    ).resolves.toEqual({
      ok: true,
      file: {
        fileId: "file-1",
        originalName: "Contrato.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        scanStatus: "NAO_VERIFICADO",
      },
    });

    mocks.submitResponse.mockResolvedValueOnce({
      responseId: "response-1",
      submittedAt: new Date(),
    });
    await expect(
      submitResponseAction("token-secreto", {
        submissionKey: "chave-de-idempotencia-123456",
        answers: { nome: "Maria" },
      }),
    ).resolves.toEqual({ ok: true });
  });

  it("mapeia indisponibilidade para a mensagem genérica de link indisponível", async () => {
    mocks.startUpload.mockRejectedValueOnce(
      new PublicSubmissionUnavailableError(),
    );
    mocks.confirmUpload.mockRejectedValueOnce(
      new PublicSubmissionUnavailableError(),
    );
    mocks.submitResponse.mockRejectedValueOnce(
      new PublicSubmissionUnavailableError(),
    );

    const results = await Promise.all([
      startUploadAction("token", {}),
      confirmUploadAction("token", {}),
      submitResponseAction("token", {}),
    ]);

    for (const result of results) {
      expect(result).toEqual({
        ok: false,
        reason: "unavailable",
        error: UNAVAILABLE_MESSAGE,
      });
    }
  });

  it("mapeia rate limit para falha genérica rate_limited sem detalhes internos", async () => {
    mocks.startUpload.mockRejectedValueOnce(new PublicRateLimitError(45));
    await expect(startUploadAction("token", {})).resolves.toEqual({
      ok: false,
      reason: "rate_limited",
      error: RATE_LIMITED_MESSAGE,
    });

    mocks.confirmUpload.mockRejectedValueOnce(new PublicRateLimitError(30));
    await expect(confirmUploadAction("token", {})).resolves.toEqual({
      ok: false,
      reason: "rate_limited",
      error: RATE_LIMITED_MESSAGE,
    });

    mocks.submitResponse.mockRejectedValueOnce(new PublicRateLimitError(60));
    await expect(submitResponseAction("token", {})).resolves.toEqual({
      ok: false,
      reason: "rate_limited",
      error: RATE_LIMITED_MESSAGE,
    });
  });

  it("converte qualquer outro erro em falha genérica sem vazar PII, respostas ou nomes", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    mocks.startUpload.mockRejectedValueOnce(new InvalidSubmissionError());
    mocks.confirmUpload.mockRejectedValueOnce(new UploadFailedError());
    mocks.submitResponse.mockRejectedValueOnce(
      new Error("Maria Silva enviou CPF 123.456.789-00 e Contrato.pdf"),
    );

    const results = await Promise.all([
      startUploadAction("token", { originalName: "Contrato.pdf" }),
      confirmUploadAction("token", { fileId: "file-1" }),
      submitResponseAction("token", {
        submissionKey: "chave-de-idempotencia-123456",
        answers: { nome: "Maria Silva", cpf: "123.456.789-00" },
      }),
    ]);

    for (const result of results) {
      expect(result).toEqual({
        ok: false,
        reason: "error",
        error: GENERIC_ERROR_MESSAGE,
      });
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain("Maria");
      expect(serialized).not.toContain("123.456.789-00");
      expect(serialized).not.toContain("Contrato");
      expect(serialized).not.toContain("token");
    }

    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
