import { z } from "zod";
import { FORM_FIELD_ID_MAX_LENGTH } from "@/lib/forms/field-types";
import { matterIdSchema } from "@/lib/schemas/matter";
import { resolveAllowedFileType } from "@/lib/storage/file-policy";
import {
  UPLOAD_MAX_FILE_SIZE_BYTES,
  UPLOAD_STALE_AFTER_HOURS,
} from "@/lib/storage/types";

const idSchema = (message: string) =>
  z.string({ error: message }).trim().min(1, message).max(100, message);

export const fieldIdSchema = z
  .string({ error: "Campo inválido." })
  .trim()
  .min(1, "Campo inválido.")
  .max(FORM_FIELD_ID_MAX_LENGTH, "Campo inválido.");

export const startUploadSchema = z
  .object({
    fieldId: fieldIdSchema,
    originalName: z
      .string({ error: "Nome de arquivo inválido." })
      .trim()
      .min(1, "Nome de arquivo inválido.")
      .max(500, "Nome de arquivo inválido."),
    mimeType: z
      .string({ error: "Tipo de arquivo inválido." })
      .trim()
      .min(1, "Tipo de arquivo inválido.")
      .max(200, "Tipo de arquivo inválido."),
    sizeBytes: z
      .number({ error: "Tamanho de arquivo inválido." })
      .int("Tamanho de arquivo inválido.")
      .positive("Tamanho de arquivo inválido.")
      .max(
        UPLOAD_MAX_FILE_SIZE_BYTES,
        `O arquivo deve ter no máximo ${UPLOAD_MAX_FILE_SIZE_BYTES} bytes.`,
      ),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      !resolveAllowedFileType({
        fileName: value.originalName,
        mimeType: value.mimeType,
      })
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["originalName"],
        message: "Tipo de arquivo não permitido.",
      });
    }
  });

export const confirmUploadSchema = z
  .object({
    fileId: idSchema("Arquivo inválido."),
  })
  .strict();

export const submitResponseSchema = z
  .object({
    submissionKey: z
      .string({ error: "Envio inválido." })
      .trim()
      .min(16, "Envio inválido.")
      .max(200, "Envio inválido."),
    answers: z.record(z.string(), z.unknown(), {
      error: "Respostas inválidas.",
    }),
  })
  .strict();

export const fileDownloadSchema = z
  .object({
    fileId: idSchema("Arquivo inválido."),
  })
  .strict();

export const matterFilesQuerySchema = z
  .object({
    matterId: matterIdSchema,
  })
  .strict();

export const responseQuerySchema = z
  .object({
    matterId: matterIdSchema,
  })
  .strict();

export const purgePendingUploadsSchema = z
  .object({
    olderThanHours: z
      .number({ error: "Período inválido." })
      .int("Período inválido.")
      .min(1, "Período inválido.")
      .max(24 * 365, "Período inválido.")
      .default(UPLOAD_STALE_AFTER_HOURS),
    now: z.date().optional(),
  })
  .strict();

export type StartUploadInput = z.infer<typeof startUploadSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;
export type SubmitResponseInput = z.infer<typeof submitResponseSchema>;
export type FileDownloadInput = z.infer<typeof fileDownloadSchema>;
export type MatterFilesQueryInput = z.infer<typeof matterFilesQuerySchema>;
export type ResponseQueryInput = z.infer<typeof responseQuerySchema>;
export type PurgePendingUploadsInput = z.infer<
  typeof purgePendingUploadsSchema
>;
