"use server";

import {
  confirmUpload,
  startUpload,
  submitResponse,
} from "@/server/services/public-submissions";
import type {
  PublicActionFailure,
  SubmitActionResult,
  UploadConfirmActionResult,
  UploadStartActionResult,
} from "./action-types";

const UNAVAILABLE_MESSAGE =
  "Este link de coleta não está mais disponível. Solicite um novo link ao escritório responsável.";
const GENERIC_ERROR_MESSAGE =
  "Não foi possível concluir o envio. Verifique os dados e tente novamente.";

/**
 * Converte qualquer falha em resposta genérica: nunca devolve detalhes de
 * validação/estado interno, PII, respostas ou nomes de arquivo ao navegador.
 */
function toFailure(error: unknown): PublicActionFailure {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === "COLLECTION_UNAVAILABLE"
  ) {
    return { ok: false, reason: "unavailable", error: UNAVAILABLE_MESSAGE };
  }

  return { ok: false, reason: "error", error: GENERIC_ERROR_MESSAGE };
}

export async function startUploadAction(
  token: string,
  input: unknown,
): Promise<UploadStartActionResult> {
  try {
    const started = await startUpload(token, input);

    return {
      ok: true,
      fileId: started.fileId,
      upload: {
        url: started.upload.url,
        method: started.upload.method,
        headers: started.upload.headers,
        expiresAt: started.upload.expiresAt.toISOString(),
      },
    };
  } catch (error) {
    return toFailure(error);
  }
}

export async function confirmUploadAction(
  token: string,
  input: unknown,
): Promise<UploadConfirmActionResult> {
  try {
    const confirmed = await confirmUpload(token, input);

    return { ok: true, file: confirmed };
  } catch (error) {
    return toFailure(error);
  }
}

export async function submitResponseAction(
  token: string,
  input: unknown,
): Promise<SubmitActionResult> {
  try {
    await submitResponse(token, input);
    return { ok: true };
  } catch (error) {
    return toFailure(error);
  }
}
