import { randomUUID } from "node:crypto";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  confirmUploadSchema,
  purgePendingUploadsSchema,
  startUploadSchema,
  submitResponseSchema,
} from "@/lib/schemas/submission";
import { buildFormResponseSchema } from "@/lib/schemas/form";
import { hashSubmissionKey, verifySubmissionKey } from "@/lib/submission-key";
import { getFileStorage } from "@/lib/storage";
import {
  inspectOfficeFile,
  matchesDeclaredFileType,
  normalizeMimeType,
  resolveAllowedFileType,
  sanitizeOriginalName,
} from "@/lib/storage/file-policy";
import { scanFile } from "@/lib/storage/scan";
import { createStorageKey, generateFileId } from "@/lib/storage/s3";
import {
  UPLOAD_MAX_FILE_SIZE_BYTES,
  UPLOAD_MAX_FILES_PER_FIELD,
  UPLOAD_MAX_FILES_PER_SUBMISSION,
  UPLOAD_MAX_SUBMISSION_SIZE_BYTES,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/storage/types";
import { runWithPublicTenant } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  InvalidSubmissionError,
  PublicSubmissionUnavailableError,
  UploadFailedError,
} from "@/server/errors";
import { recordPublicAudit } from "@/server/services/audit";
import {
  consumePublicActionRateLimit,
  findExpiredPendingUploads,
  findOrphanConfirmedUploads,
  withResolvedPublicLink,
} from "@/server/services/public-links";

export type PublicRequestContext = {
  /** IP já normalizado pelo request; nunca persistido em claro. */
  ip?: string | null;
};

function unavailable(): never {
  throw new PublicSubmissionUnavailableError();
}

function invalid(): never {
  throw new InvalidSubmissionError();
}

export type StartUploadResult = {
  fileId: string;
  upload: {
    url: string;
    method: "PUT";
    headers: Record<string, string>;
    expiresAt: Date;
  };
};

export type ConfirmedUploadResult = {
  fileId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: "NAO_VERIFICADO" | "LIMPO" | "INFECTADO";
};

export type SubmitResponseResult = {
  responseId: string;
  submittedAt: Date;
};

/**
 * Inicia upload direto (URL pré-assinada) de um arquivo para campo ARQUIVO.
 * Pré-registra UploadedFile como PENDENTE; a chave de storage é sempre
 * `<organizationId>/<fileId>` gerada no servidor, nunca derivada do nome.
 */
export async function startUpload(
  token: string | null | undefined,
  input: unknown,
  context: PublicRequestContext = {},
): Promise<StartUploadResult> {
  await consumePublicActionRateLimit("upload_start", context.ip);

  const parsed = startUploadSchema.safeParse(input);
  if (!parsed.success) {
    invalid();
  }

  const data = parsed.data;
  const originalName = sanitizeOriginalName(data.originalName);
  const allowed = resolveAllowedFileType({
    fileName: originalName,
    mimeType: data.mimeType,
  });
  if (!allowed) {
    invalid();
  }

  const result = await withResolvedPublicLink(
    token,
    { allowSubmitted: false, recordAccess: false, ip: context.ip },
    async (resolved) => {
      const field = resolved.definition.fields.find(
        (candidate) => candidate.id === data.fieldId,
      );

      if (!field || field.type !== "ARQUIVO") {
        invalid();
      }

      const db = tenantDb();
      const [filesInField, filesInLink, sizeAggregate] = await Promise.all([
        db.uploadedFile.count({
          where: {
            collectionLinkId: resolved.linkId,
            fieldId: data.fieldId,
          },
        }),
        db.uploadedFile.count({
          where: { collectionLinkId: resolved.linkId },
        }),
        db.uploadedFile.aggregate({
          where: { collectionLinkId: resolved.linkId },
          _sum: { sizeBytes: true },
        }),
      ]);

      if (
        filesInField >= UPLOAD_MAX_FILES_PER_FIELD ||
        filesInLink >= UPLOAD_MAX_FILES_PER_SUBMISSION
      ) {
        invalid();
      }

      const usedBytes = sizeAggregate._sum.sizeBytes ?? 0;
      if (
        data.sizeBytes > UPLOAD_MAX_FILE_SIZE_BYTES ||
        usedBytes + data.sizeBytes > UPLOAD_MAX_SUBMISSION_SIZE_BYTES
      ) {
        invalid();
      }

      const fileId = generateFileId();
      const storageKey = createStorageKey(resolved.organizationId, fileId);

      try {
        const storage = getFileStorage();
        await db.uploadedFile.create({
          data: {
            id: fileId,
            collectionLinkId: resolved.linkId,
            fieldId: data.fieldId,
            storageKey,
            originalName,
            mimeType: allowed.mimeType,
            sizeBytes: data.sizeBytes,
            status: "PENDENTE",
            scanStatus: "NAO_VERIFICADO",
          },
        } as unknown as Prisma.UploadedFileCreateArgs);

        const target = await storage.createUploadTarget({
          storageKey,
          contentType: allowed.mimeType,
          expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
        });

        return {
          fileId,
          upload: {
            url: target.url,
            method: target.method,
            headers: target.headers,
            expiresAt: target.expiresAt,
          },
        };
      } catch (error) {
        await db.uploadedFile
          .deleteMany({ where: { id: fileId, status: "PENDENTE" } })
          .catch(() => undefined);
        if (error instanceof InvalidSubmissionError) {
          throw error;
        }
        throw new UploadFailedError();
      }
    },
  );

  if (!result) {
    unavailable();
  }

  return result;
}

/**
 * Finaliza um upload PENDENTE após o PUT direto: confere existência, tamanho
 * real, content-type real e magic bytes; executa o hook scanFile; marca como
 * CONFIRMADO. Idempotente quando o arquivo já está CONFIRMADO.
 */
export async function confirmUpload(
  token: string | null | undefined,
  input: unknown,
  context: PublicRequestContext = {},
): Promise<ConfirmedUploadResult> {
  await consumePublicActionRateLimit("upload_confirm", context.ip);

  const parsed = confirmUploadSchema.safeParse(input);
  if (!parsed.success) {
    invalid();
  }

  const result = await withResolvedPublicLink(
    token,
    { allowSubmitted: false, recordAccess: false, ip: context.ip },
    async (resolved) => {
      const db = tenantDb();
      const file = await db.uploadedFile.findFirst({
        where: {
          id: parsed.data.fileId,
          collectionLinkId: resolved.linkId,
        },
      });

      if (!file) {
        invalid();
      }

      if (file.status === "CONFIRMADO") {
        return {
          fileId: file.id,
          originalName: file.originalName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          scanStatus: file.scanStatus,
        };
      }

      const allowed = resolveAllowedFileType({
        fileName: file.originalName,
        mimeType: file.mimeType,
      });
      if (!allowed) {
        invalid();
      }

      let storage: ReturnType<typeof getFileStorage>;
      let head: Awaited<ReturnType<typeof storage.head>>;

      const requiresFullContent =
        allowed.kind === "zip" || allowed.kind === "text";
      const readLimit = requiresFullContent ? UPLOAD_MAX_FILE_SIZE_BYTES : 4096;
      let bytes: Uint8Array | null;

      try {
        storage = getFileStorage();
        head = await storage.head(file.storageKey);
        bytes = head
          ? await storage.read(file.storageKey, { maxBytes: readLimit })
          : null;
      } catch {
        throw new UploadFailedError();
      }

      if (!head) {
        invalid();
      }

      const actualSize = head.sizeBytes;
      if (
        !Number.isInteger(actualSize) ||
        actualSize <= 0 ||
        actualSize > UPLOAD_MAX_FILE_SIZE_BYTES
      ) {
        invalid();
      }

      const headMime = head.contentType
        ? normalizeMimeType(head.contentType)
        : "";
      if (headMime !== file.mimeType) {
        invalid();
      }

      const otherSizes = await db.uploadedFile.aggregate({
        where: {
          collectionLinkId: resolved.linkId,
          id: { not: file.id },
        },
        _sum: { sizeBytes: true },
      });
      if (
        (otherSizes._sum.sizeBytes ?? 0) + actualSize >
        UPLOAD_MAX_SUBMISSION_SIZE_BYTES
      ) {
        invalid();
      }

      if (
        !bytes ||
        (requiresFullContent && bytes.byteLength !== actualSize) ||
        !matchesDeclaredFileType(allowed, bytes)
      ) {
        invalid();
      }

      if (allowed.kind === "zip" && !inspectOfficeFile(allowed, bytes)) {
        invalid();
      }

      const scanStatus = await scanFile({
        storageKey: file.storageKey,
        mimeType: file.mimeType,
        sizeBytes: actualSize,
      });

      if (scanStatus === "INFECTADO") {
        await db.uploadedFile.update({
          where: { id: file.id },
          data: { scanStatus: "INFECTADO", sizeBytes: actualSize },
        });
        await storage.delete(file.storageKey).catch(() => undefined);
        invalid();
      }

      const confirmedAt = new Date();
      const updated = await db.uploadedFile.updateMany({
        where: { id: file.id, status: "PENDENTE" },
        data: {
          status: "CONFIRMADO",
          scanStatus,
          sizeBytes: actualSize,
          confirmedAt,
        },
      });

      if (updated.count === 0) {
        const current = await db.uploadedFile.findFirst({
          where: { id: file.id, collectionLinkId: resolved.linkId },
        });
        if (!current || current.status !== "CONFIRMADO") {
          invalid();
        }
        return {
          fileId: current.id,
          originalName: current.originalName,
          mimeType: current.mimeType,
          sizeBytes: current.sizeBytes,
          scanStatus: current.scanStatus,
        };
      }

      return {
        fileId: file.id,
        originalName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: actualSize,
        scanStatus,
      };
    },
  );

  if (!result) {
    unavailable();
  }

  return result;
}

type AnswerFileReference = {
  fileId: string;
  fieldId: string;
};

/**
 * Recebe e valida respostas no servidor com o schema gerado da FormVersion,
 * confere arquivos CONFIRMADOS do próprio link, cria FormResponse + vincula
 * UploadedFile + audita submission.received (ator nulo) na mesma transação.
 * Idempotente pela submissionKey; segundo envio com nova chave é rejeitado.
 */
export async function submitResponse(
  token: string | null | undefined,
  input: unknown,
  context: PublicRequestContext = {},
): Promise<SubmitResponseResult> {
  await consumePublicActionRateLimit("submit", context.ip);

  const parsed = submitResponseSchema.safeParse(input);
  if (!parsed.success) {
    invalid();
  }

  const { submissionKey, answers } = parsed.data;
  const submissionKeyHash = hashSubmissionKey(submissionKey);

  const result = await withResolvedPublicLink(
    token,
    { allowSubmitted: true, recordAccess: false, ip: context.ip },
    async (resolved) => {
      const db = tenantDb();

      const existing = await db.formResponse.findFirst({
        where: { collectionLinkId: resolved.linkId },
      });

      if (existing) {
        if (!verifySubmissionKey(submissionKey, existing.submissionKeyHash)) {
          unavailable();
        }

        return {
          responseId: existing.id,
          submittedAt: existing.submittedAt,
        };
      }

      const schema = buildFormResponseSchema({
        definition: resolved.definition,
      } as Parameters<typeof buildFormResponseSchema>[0]);
      const parsedAnswers = schema.safeParse(answers);
      if (!parsedAnswers.success) {
        invalid();
      }

      const fileReferences: AnswerFileReference[] = [];
      for (const field of resolved.definition.fields) {
        if (field.type !== "ARQUIVO") {
          continue;
        }

        const value = parsedAnswers.data[field.id];
        if (Array.isArray(value)) {
          for (const fileId of value) {
            if (typeof fileId === "string") {
              fileReferences.push({ fileId, fieldId: field.id });
            }
          }
        }
      }

      const seenFiles = new Map<string, string>();
      for (const reference of fileReferences) {
        const existingField = seenFiles.get(reference.fileId);
        if (existingField && existingField !== reference.fieldId) {
          invalid();
        }
        seenFiles.set(reference.fileId, reference.fieldId);
      }

      const uniqueFileIds = [...seenFiles.keys()];
      let totalFileBytes = 0;

      if (uniqueFileIds.length > UPLOAD_MAX_FILES_PER_SUBMISSION) {
        invalid();
      }

      if (uniqueFileIds.length > 0) {
        const files = await db.uploadedFile.findMany({
          where: {
            id: { in: uniqueFileIds },
            collectionLinkId: resolved.linkId,
          },
        });

        if (files.length !== uniqueFileIds.length) {
          invalid();
        }

        const filesById = new Map(files.map((file) => [file.id, file]));
        const countByField = new Map<string, number>();

        for (const [fileId, fieldId] of seenFiles) {
          const file = filesById.get(fileId);
          if (
            !file ||
            file.collectionLinkId !== resolved.linkId ||
            file.fieldId !== fieldId ||
            file.status !== "CONFIRMADO" ||
            file.scanStatus === "INFECTADO"
          ) {
            invalid();
          }

          const count = (countByField.get(fieldId) ?? 0) + 1;
          if (count > UPLOAD_MAX_FILES_PER_FIELD) {
            invalid();
          }
          countByField.set(fieldId, count);
          totalFileBytes += file.sizeBytes;
        }
      }

      if (totalFileBytes > UPLOAD_MAX_SUBMISSION_SIZE_BYTES) {
        invalid();
      }

      const responseId = randomUUID();
      const submittedAt = new Date();

      try {
        await db.$transaction(async (tx) => {
          await tx.formResponse.create({
            data: {
              id: responseId,
              collectionLinkId: resolved.linkId,
              matterId: resolved.matterId,
              formVersionId: resolved.formVersionId,
              answers: parsedAnswers.data as Prisma.InputJsonValue,
              submittedAt,
              submissionKeyHash,
            },
          } as unknown as Prisma.FormResponseCreateArgs);

          if (uniqueFileIds.length > 0) {
            const updatedFiles = await tx.uploadedFile.updateMany({
              where: {
                id: { in: uniqueFileIds },
                collectionLinkId: resolved.linkId,
                status: "CONFIRMADO",
              },
              data: { responseId },
            });

            if (updatedFiles.count !== uniqueFileIds.length) {
              invalid();
            }
          }

          await recordPublicAudit(
            {
              entityType: "submission",
              entityId: responseId,
              action: "submission.received",
              changedFields: [],
            },
            tx,
          );
        });
      } catch (error) {
        if ((error as { code?: string }).code === "P2002") {
          const raced = await db.formResponse.findFirst({
            where: { collectionLinkId: resolved.linkId },
          });

          if (!raced) {
            unavailable();
          }

          if (!verifySubmissionKey(submissionKey, raced.submissionKeyHash)) {
            unavailable();
          }

          return {
            responseId: raced.id,
            submittedAt: raced.submittedAt,
          };
        }

        throw error;
      }

      return { responseId, submittedAt };
    },
  );

  if (!result) {
    unavailable();
  }

  return result;
}

/**
 * Expurgo de uploads:
 * - `PENDENTE` com mais de N horas (padrão 24h);
 * - `CONFIRMADO` órfãos (`responseId` nulo) de links indisponíveis (expirado,
 *   revogado ou já respondido), sem prazo de idade adicional.
 *
 * Chamável por cron/script; não agenda nada. Remove primeiro o registro
 * condicional e só então o objeto no storage, para nunca apagar um arquivo
 * confirmado/vinculado concorrentemente.
 */
export async function purgeExpiredPendingUploads(
  input: unknown = {},
): Promise<{ deleted: number; failed: number }> {
  const parsed = purgePendingUploadsSchema.safeParse(input);
  const olderThanHours = parsed.success
    ? parsed.data.olderThanHours
    : purgePendingUploadsSchema.parse({}).olderThanHours;
  const now = parsed.success && parsed.data.now ? parsed.data.now : new Date();
  const cutoff = new Date(now.getTime() - olderThanHours * 60 * 60 * 1000);

  const [pendingCandidates, orphanConfirmedCandidates] = await Promise.all([
    findExpiredPendingUploads(cutoff),
    findOrphanConfirmedUploads(now),
  ]);
  const storage = getFileStorage();
  let deleted = 0;
  let failed = 0;

  async function deleteCandidate(
    candidate: { id: string; organizationId: string; storageKey: string },
    where: {
      status: "PENDENTE" | "CONFIRMADO";
      createdAt?: { lt: Date };
      responseId?: null;
    },
  ): Promise<void> {
    const removed = await runWithPublicTenant(
      candidate.organizationId,
      async () => {
        const result = await tenantDb().uploadedFile.deleteMany({
          where: {
            id: candidate.id,
            status: where.status,
            ...(where.createdAt ? { createdAt: where.createdAt } : {}),
            ...(where.responseId === null ? { responseId: null } : {}),
          },
        });
        return result.count;
      },
    );

    if (removed === 0) {
      return;
    }

    try {
      await storage.delete(candidate.storageKey);
    } catch {
      failed += 1;
    }
    deleted += removed;
  }

  for (const candidate of pendingCandidates) {
    await deleteCandidate(candidate, {
      status: "PENDENTE",
      createdAt: { lt: cutoff },
    });
  }

  for (const candidate of orphanConfirmedCandidates) {
    await deleteCandidate(candidate, {
      status: "CONFIRMADO",
      responseId: null,
    });
  }

  return { deleted, failed };
}
