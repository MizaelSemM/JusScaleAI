import { z } from "zod";
import { clientIdSchema } from "@/lib/schemas/client";
import {
  MATTER_STATUS_VALUES,
  type MatterStatusValue,
} from "@/lib/matter-status";

function optionalTextToNull(value: unknown): unknown {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === "string" && value.trim() === "") {
    return null;
  }

  return value;
}

const titleField = z
  .string({ error: "Informe o título do atendimento." })
  .trim()
  .min(2, "O título deve ter pelo menos 2 caracteres.")
  .max(200, "O título deve ter no máximo 200 caracteres.");

const optionalDescriptionField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(4000, "A descrição deve ter no máximo 4000 caracteres.")
    .nullable(),
);

const optionalAreaField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(100, "A área deve ter no máximo 100 caracteres.")
    .nullable(),
);

export const matterIdSchema = z
  .string({ error: "Atendimento inválido." })
  .trim()
  .min(1, "Atendimento inválido.")
  .max(100, "Atendimento inválido.");

export const matterStatusSchema = z.enum(MATTER_STATUS_VALUES, {
  error: "Status do atendimento inválido.",
});

export const matterDetailsSchema = z.object({
  title: titleField,
  description: optionalDescriptionField,
  area: optionalAreaField,
});

export const createMatterSchema = matterDetailsSchema.extend({
  clientId: clientIdSchema,
});

export const updateMatterSchema = matterDetailsSchema;

export const changeMatterStatusSchema = z.object({
  status: matterStatusSchema,
});

export type MatterDetailsInput = z.infer<typeof matterDetailsSchema>;
export type CreateMatterInput = z.infer<typeof createMatterSchema>;
export type MatterStatusInput = z.infer<typeof matterStatusSchema>;

export const MATTER_LIST_DEFAULT_PAGE_SIZE = 10;
export const MATTER_LIST_MAX_PAGE_SIZE = 50;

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

const matterStatusFilterValues = [
  ...MATTER_STATUS_VALUES,
  "all",
] as const satisfies readonly (MatterStatusValue | "all")[];

const optionalClientIdFilter = z.preprocess((value) => {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  return value;
}, clientIdSchema.optional());

export const listMattersSchema = z.object({
  clientId: optionalClientIdFilter,
  status: z.preprocess(
    (value) =>
      typeof value === "string" &&
      (matterStatusFilterValues as readonly string[]).includes(value)
        ? value
        : "all",
    z.enum(matterStatusFilterValues),
  ),
  search: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : ""),
    z.string().max(100, "A busca deve ter no máximo 100 caracteres."),
  ),
  page: z.preprocess(
    (value) => toPositiveInteger(value, 1),
    z.number().int().min(1),
  ),
  pageSize: z.preprocess(
    (value) =>
      toPositiveInteger(
        value,
        MATTER_LIST_DEFAULT_PAGE_SIZE,
        MATTER_LIST_MAX_PAGE_SIZE,
      ),
    z.number().int().min(1).max(MATTER_LIST_MAX_PAGE_SIZE),
  ),
});

export type ListMattersInput = z.infer<typeof listMattersSchema>;
