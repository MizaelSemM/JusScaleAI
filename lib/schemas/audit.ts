import { z } from "zod";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_FIELDS,
  AUDIT_ENTITY_TYPES,
} from "@/lib/audit";
import { isValidMatterStatusTransition } from "@/lib/matter-status";
import { matterStatusSchema } from "@/lib/schemas/matter";

const AUDIT_FIELD_VALUES = [
  ...AUDIT_ENTITY_FIELDS.client,
  ...AUDIT_ENTITY_FIELDS.matter,
  ...AUDIT_ENTITY_FIELDS.form,
  ...AUDIT_ENTITY_FIELDS.collection_link,
] as const;

const auditFieldSchema = z.enum(AUDIT_FIELD_VALUES, {
  error: "Campo de auditoria inválido.",
});

const auditMetadataSchema = z
  .object({
    fromStatus: matterStatusSchema,
    toStatus: matterStatusSchema,
  })
  .strict();

const optionalRequestIdSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") {
      return value === null ? undefined : value;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  },
  z
    .string()
    .max(100, "Identificador de requisição inválido.")
    .regex(/^[A-Za-z0-9._:-]+$/, "Identificador de requisição inválido.")
    .optional(),
);

export const recordAuditSchema = z
  .object({
    entityType: z.enum(AUDIT_ENTITY_TYPES, {
      error: "Entidade de auditoria inválida.",
    }),
    entityId: z
      .string({ error: "Entidade de auditoria inválida." })
      .trim()
      .min(1, "Entidade de auditoria inválida.")
      .max(100, "Entidade de auditoria inválida."),
    action: z.enum(AUDIT_ACTIONS, {
      error: "Ação de auditoria inválida.",
    }),
    changedFields: z.array(auditFieldSchema).max(20).default([]),
    metadata: auditMetadataSchema.optional(),
    requestId: optionalRequestIdSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.action.startsWith(`${value.entityType}.`)) {
      ctx.addIssue({
        code: "custom",
        path: ["action"],
        message: "Ação de auditoria não corresponde à entidade.",
      });
    }

    const allowedFields: readonly string[] =
      AUDIT_ENTITY_FIELDS[value.entityType];

    if (value.changedFields.some((field) => !allowedFields.includes(field))) {
      ctx.addIssue({
        code: "custom",
        path: ["changedFields"],
        message: "Campos alterados não correspondem à entidade.",
      });
    }

    if (value.action === "matter.status_changed") {
      if (!value.metadata) {
        ctx.addIssue({
          code: "custom",
          path: ["metadata"],
          message: "Metadados de status são obrigatórios.",
        });
        return;
      }

      if (
        !isValidMatterStatusTransition(
          value.metadata.fromStatus,
          value.metadata.toStatus,
        )
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["metadata"],
          message: "Transição de status inválida na auditoria.",
        });
      }

      return;
    }

    if (value.metadata) {
      ctx.addIssue({
        code: "custom",
        path: ["metadata"],
        message: "Metadados não são permitidos para esta ação.",
      });
    }
  });

export type RecordAuditInput = z.infer<typeof recordAuditSchema>;

export const AUDIT_LIST_DEFAULT_PAGE_SIZE = 10;
export const AUDIT_LIST_MAX_PAGE_SIZE = 50;

const auditEntityTypeFilterValues = [...AUDIT_ENTITY_TYPES, "all"] as const;

function toPositiveInteger(
  value: unknown,
  fallback: number,
  max?: number,
): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value.trim())
        ? Number(value.trim())
        : Number.NaN;

  if (
    !Number.isInteger(parsed) ||
    parsed < 1 ||
    (max !== undefined && parsed > max)
  ) {
    return fallback;
  }

  return parsed;
}

function parseDateFilter(value: unknown, endOfDay: boolean): Date | undefined {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();

  if (trimmed === "") {
    return undefined;
  }

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (dateOnly) {
    const parsed = new Date(
      `${trimmed}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`,
    );

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== trimmed
    ) {
      return undefined;
    }

    return parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export const listAuditLogsSchema = z.object({
  entityType: z.preprocess(
    (value) =>
      typeof value === "string" &&
      (auditEntityTypeFilterValues as readonly string[]).includes(value)
        ? value
        : "all",
    z.enum(auditEntityTypeFilterValues),
  ),
  actorUserId: z.preprocess((value) => {
    if (typeof value !== "string") {
      return undefined;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }, z.string().max(100, "Ator inválido.").optional()),
  from: z.preprocess(
    (value) => parseDateFilter(value, false),
    z.date().optional(),
  ),
  to: z.preprocess(
    (value) => parseDateFilter(value, true),
    z.date().optional(),
  ),
  page: z.preprocess(
    (value) => toPositiveInteger(value, 1),
    z.number().int().min(1),
  ),
  pageSize: z.preprocess(
    (value) =>
      toPositiveInteger(
        value,
        AUDIT_LIST_DEFAULT_PAGE_SIZE,
        AUDIT_LIST_MAX_PAGE_SIZE,
      ),
    z.number().int().min(1).max(AUDIT_LIST_MAX_PAGE_SIZE),
  ),
});

export type ListAuditLogsInput = z.infer<typeof listAuditLogsSchema>;
