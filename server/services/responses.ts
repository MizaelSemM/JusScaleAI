import { formDefinitionSchema } from "@/lib/schemas/form";
import {
  fileDownloadSchema,
  matterFilesQuerySchema,
  responseQuerySchema,
} from "@/lib/schemas/submission";
import type { FormFieldType } from "@/lib/forms/field-types";
import type { UploadedFileScanStatusValue } from "@/lib/storage/scan-status";
import { getFileStorage } from "@/lib/storage";
import type { DownloadUrl } from "@/lib/storage/types";
import { DOWNLOAD_URL_MAX_TTL_SECONDS } from "@/lib/storage/types";
import { requireAuthenticatedTenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  FileNotFoundError,
  FileUnavailableError,
  MatterNotFoundError,
} from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

function parseMatterQuery(
  input: unknown,
  schema: typeof responseQuerySchema | typeof matterFilesQuerySchema,
): { matterId: string } {
  const normalized = typeof input === "string" ? { matterId: input } : input;
  return schema.parse(normalized);
}

export type MatterResponseFieldView = {
  fieldId: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options: Array<{ id: string; label: string }>;
  value: unknown;
};

export type MatterResponseView = {
  id: string;
  submittedAt: Date;
  formName: string;
  formVersion: number;
  fields: MatterResponseFieldView[];
};

/**
 * Retorna a resposta mais recente do atendimento com os campos da versão
 * publicada que foi respondida. Exige contexto autenticado; o tenantDb()
 * garante que outra organização nunca enxergue o atendimento/resposta.
 */
export async function getResponseForMatter(
  input: unknown,
): Promise<MatterResponseView | null> {
  const { matterId } = parseMatterQuery(input, responseQuerySchema);
  requireAuthenticatedTenantContext();
  const db = tenantDb();

  const matter = await db.matter.findFirst({
    where: { id: matterId },
    select: { id: true },
  });

  if (!matter) {
    throw new MatterNotFoundError();
  }

  const response = await db.formResponse.findFirst({
    where: { matterId },
    orderBy: { submittedAt: "desc" },
  });

  if (!response) {
    return null;
  }

  const version = await db.formVersion.findFirst({
    where: { id: response.formVersionId },
    select: {
      version: true,
      definition: true,
      form: { select: { name: true } },
    },
  });

  if (!version) {
    return null;
  }

  const parsedDefinition = formDefinitionSchema.safeParse(version.definition);

  if (!parsedDefinition.success) {
    return null;
  }

  const answers =
    response.answers &&
    typeof response.answers === "object" &&
    !Array.isArray(response.answers)
      ? (response.answers as Record<string, unknown>)
      : {};

  const fields = [...parsedDefinition.data.fields]
    .sort((first, second) => first.order - second.order)
    .map((field) => ({
      fieldId: field.id,
      label: field.label,
      type: field.type,
      required: field.required,
      options: (field.options ?? []).map((option) => ({
        id: option.id,
        label: option.label,
      })),
      value: answers[field.id] ?? null,
    }));

  return {
    id: response.id,
    submittedAt: response.submittedAt,
    formName: version.form.name,
    formVersion: version.version,
    fields,
  };
}

export type MatterFileSummary = {
  id: string;
  fieldId: string;
  fieldLabel: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: UploadedFileScanStatusValue;
  createdAt: Date;
  confirmedAt: Date | null;
};

/**
 * Lista os arquivos confirmados vinculados às respostas do atendimento.
 * Nunca expõe storageKey ao cliente/UI.
 */
export async function listFilesForMatter(
  input: unknown,
): Promise<MatterFileSummary[]> {
  const { matterId } = parseMatterQuery(input, matterFilesQuerySchema);
  requireAuthenticatedTenantContext();
  const db = tenantDb();

  const matter = await db.matter.findFirst({
    where: { id: matterId },
    select: { id: true },
  });

  if (!matter) {
    throw new MatterNotFoundError();
  }

  const responses = await db.formResponse.findMany({
    where: { matterId },
    select: { id: true, formVersionId: true },
  });

  if (responses.length === 0) {
    return [];
  }

  const files = await db.uploadedFile.findMany({
    where: {
      responseId: { in: responses.map((response) => response.id) },
      status: "CONFIRMADO",
    },
    orderBy: [{ createdAt: "asc" }],
    select: {
      id: true,
      fieldId: true,
      responseId: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      scanStatus: true,
      createdAt: true,
      confirmedAt: true,
    },
  });

  if (files.length === 0) {
    return [];
  }

  const versionIds = [
    ...new Set(responses.map((response) => response.formVersionId)),
  ];
  const versions = await db.formVersion.findMany({
    where: { id: { in: versionIds } },
    select: { id: true, definition: true },
  });

  const labelsByVersion = new Map<string, Map<string, string>>();

  for (const version of versions) {
    const parsed = formDefinitionSchema.safeParse(version.definition);
    const labels = new Map<string, string>();

    if (parsed.success) {
      for (const field of parsed.data.fields) {
        labels.set(field.id, field.label);
      }
    }

    labelsByVersion.set(version.id, labels);
  }

  const versionByResponse = new Map(
    responses.map((response) => [response.id, response.formVersionId]),
  );

  return files.map((file) => {
    const versionId = file.responseId
      ? versionByResponse.get(file.responseId)
      : undefined;
    const fieldLabel = versionId
      ? (labelsByVersion.get(versionId)?.get(file.fieldId) ?? null)
      : null;

    return {
      id: file.id,
      fieldId: file.fieldId,
      fieldLabel,
      originalName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      scanStatus: file.scanStatus as UploadedFileScanStatusValue,
      createdAt: file.createdAt,
      confirmedAt: file.confirmedAt,
    };
  });
}

export type FileDownloadResult = {
  fileId: string;
  url: string;
  expiresAt: Date;
  fileName: string;
  mimeType: string;
  scanStatus: UploadedFileScanStatusValue;
};

/**
 * Gera URL assinada de curta duração (<= 60s) para arquivo confirmado e
 * vinculado a uma resposta do atendimento. Exige sessão/organização válidas,
 * bloqueia arquivos infectados e registra `file.downloaded` sem nome/PII.
 */
export async function getFileDownloadUrl(
  input: unknown,
): Promise<FileDownloadResult> {
  const parsed = fileDownloadSchema.safeParse(input);

  if (!parsed.success) {
    throw new FileNotFoundError();
  }

  requireAuthenticatedTenantContext();
  const db = tenantDb();

  const file = await db.uploadedFile.findFirst({
    where: { id: parsed.data.fileId },
    select: {
      id: true,
      storageKey: true,
      originalName: true,
      mimeType: true,
      scanStatus: true,
      status: true,
      responseId: true,
    },
  });

  if (
    !file ||
    file.status !== "CONFIRMADO" ||
    file.responseId === null ||
    file.scanStatus === "INFECTADO"
  ) {
    throw new FileNotFoundError();
  }

  let download: DownloadUrl;

  try {
    const storage = getFileStorage();
    download = await storage.getDownloadUrl({
      storageKey: file.storageKey,
      expiresInSeconds: DOWNLOAD_URL_MAX_TTL_SECONDS,
      fileName: file.originalName,
    });
  } catch {
    throw new FileUnavailableError();
  }

  if (
    !download ||
    typeof download.url !== "string" ||
    download.url.length === 0
  ) {
    throw new FileUnavailableError();
  }

  const maxExpiry = Date.now() + DOWNLOAD_URL_MAX_TTL_SECONDS * 1000;
  const expiresAt = new Date(Math.min(download.expiresAt.getTime(), maxExpiry));

  await recordAudit({
    entityType: "file",
    entityId: file.id,
    action: "file.downloaded",
    changedFields: [],
  });

  return {
    fileId: file.id,
    url: download.url,
    expiresAt,
    fileName: file.originalName,
    mimeType: file.mimeType,
    scanStatus: file.scanStatus as UploadedFileScanStatusValue,
  };
}
