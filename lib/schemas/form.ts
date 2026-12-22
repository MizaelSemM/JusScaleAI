import { z } from "zod";
import {
  FORM_FIELD_HELP_TEXT_MAX_LENGTH,
  FORM_FIELD_ID_MAX_LENGTH,
  FORM_FIELD_ID_PATTERN,
  FORM_FIELD_LABEL_MAX_LENGTH,
  FORM_FIELD_MAX_ORDER,
  FORM_FIELD_OPTION_LABEL_MAX_LENGTH,
  FORM_FIELD_TYPES,
  FORM_FIELD_TYPE_RULES,
  FORM_MAX_FIELDS,
  type FormDefinition,
  type FormFieldDefinition,
} from "@/lib/forms/field-types";
import { FORM_STATUS_VALUES } from "@/lib/form-status";
import type { FormVersion } from "@/lib/generated/prisma/client";
import {
  isValidCnpj,
  isValidCpf,
  normalizePhoneNumber,
} from "@/lib/schemas/client";
import { UPLOAD_MAX_FILES_PER_FIELD } from "@/lib/storage/types";

function optionalTextToNull(value: unknown): unknown {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === "string" && value.trim() === "") {
    return null;
  }

  return value;
}

export const FORM_NAME_MAX_LENGTH = 200;
export const FORM_DESCRIPTION_MAX_LENGTH = 4000;
export const FORM_AREA_MAX_LENGTH = 100;
export const FORM_ANSWER_TEXTO_CURTO_MAX_LENGTH = 500;
export const FORM_ANSWER_TEXTO_LONGO_MAX_LENGTH = 5000;
export const FORM_ANSWER_ARQUIVO_REFERENCE_MAX_LENGTH = 500;
export const FORM_RESPONSE_MAX_TOTAL_BYTES = 64 * 1024;
export const FORM_LIST_DEFAULT_PAGE_SIZE = 10;
export const FORM_LIST_MAX_PAGE_SIZE = 50;

const formNameField = z
  .string({ error: "Informe o nome do formulário." })
  .trim()
  .min(2, "O nome deve ter pelo menos 2 caracteres.")
  .max(
    FORM_NAME_MAX_LENGTH,
    `O nome deve ter no máximo ${FORM_NAME_MAX_LENGTH} caracteres.`,
  );

const optionalDescriptionField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(
      FORM_DESCRIPTION_MAX_LENGTH,
      `A descrição deve ter no máximo ${FORM_DESCRIPTION_MAX_LENGTH} caracteres.`,
    )
    .nullable(),
);

const optionalAreaField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(
      FORM_AREA_MAX_LENGTH,
      `A área deve ter no máximo ${FORM_AREA_MAX_LENGTH} caracteres.`,
    )
    .nullable(),
);

const formFieldIdSchema = z
  .string({ error: "Identificador de campo inválido." })
  .trim()
  .min(1, "Identificador de campo inválido.")
  .max(FORM_FIELD_ID_MAX_LENGTH, "Identificador de campo inválido.")
  .regex(FORM_FIELD_ID_PATTERN, "Identificador de campo inválido.");

const formFieldOptionSchema = z
  .object({
    id: formFieldIdSchema,
    label: z
      .string({ error: "Informe o rótulo da opção." })
      .trim()
      .min(1, "Informe o rótulo da opção.")
      .max(
        FORM_FIELD_OPTION_LABEL_MAX_LENGTH,
        `O rótulo da opção deve ter no máximo ${FORM_FIELD_OPTION_LABEL_MAX_LENGTH} caracteres.`,
      ),
  })
  .strict();

export const formFieldDefinitionSchema = z
  .object({
    id: formFieldIdSchema,
    type: z.enum(FORM_FIELD_TYPES, {
      error: "Tipo de campo inválido.",
    }),
    label: z
      .string({ error: "Informe o rótulo do campo." })
      .trim()
      .min(1, "Informe o rótulo do campo.")
      .max(
        FORM_FIELD_LABEL_MAX_LENGTH,
        `O rótulo deve ter no máximo ${FORM_FIELD_LABEL_MAX_LENGTH} caracteres.`,
      ),
    helpText: z.preprocess(
      optionalTextToNull,
      z
        .string()
        .trim()
        .max(
          FORM_FIELD_HELP_TEXT_MAX_LENGTH,
          `O texto de ajuda deve ter no máximo ${FORM_FIELD_HELP_TEXT_MAX_LENGTH} caracteres.`,
        )
        .nullable(),
    ),
    required: z.boolean({ error: "Informe se o campo é obrigatório." }),
    order: z
      .number({ error: "Ordem do campo inválida." })
      .int("Ordem do campo inválida.")
      .min(0, "Ordem do campo inválida.")
      .max(FORM_FIELD_MAX_ORDER, "Ordem do campo inválida."),
    options: z.preprocess(
      (value) => (value === null ? undefined : value),
      z
        .array(formFieldOptionSchema, { error: "Opções do campo inválidas." })
        .optional(),
    ),
  })
  .strict()
  .superRefine((field, ctx) => {
    const rule = FORM_FIELD_TYPE_RULES[field.type];

    if (rule.requiresOptions) {
      if (!field.options) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Campos de seleção exigem opções.",
        });
        return;
      }

      if (
        field.options.length < rule.minOptions ||
        field.options.length > rule.maxOptions
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: `O campo deve ter entre ${rule.minOptions} e ${rule.maxOptions} opções.`,
        });
      }

      const seenOptions = new Set<string>();

      field.options.forEach((option, index) => {
        if (seenOptions.has(option.id)) {
          ctx.addIssue({
            code: "custom",
            path: ["options", index, "id"],
            message: "Identificador de opção repetido.",
          });
        }

        seenOptions.add(option.id);
      });

      return;
    }

    if (field.options && field.options.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Opções não são permitidas para este tipo de campo.",
      });
    }
  });

export const formDefinitionSchema = z
  .object({
    fields: z
      .array(formFieldDefinitionSchema, {
        error: "A lista de campos da definição é obrigatória.",
      })
      .max(
        FORM_MAX_FIELDS,
        `O formulário pode ter no máximo ${FORM_MAX_FIELDS} campos.`,
      ),
  })
  .strict()
  .superRefine((definition, ctx) => {
    const seenIds = new Set<string>();
    const seenOrders = new Set<number>();

    definition.fields.forEach((field, index) => {
      if (seenIds.has(field.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "id"],
          message: "Identificador de campo repetido.",
        });
      }

      seenIds.add(field.id);

      if (seenOrders.has(field.order)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "order"],
          message: "Ordem de campo repetida.",
        });
      }

      seenOrders.add(field.order);
    });
  });

const formHeaderSchema = z.object({
  name: formNameField,
  description: optionalDescriptionField,
  area: optionalAreaField,
});

export const createFormSchema = formHeaderSchema.extend({
  definition: formDefinitionSchema.default({ fields: [] }),
});

export const updateFormDraftSchema = formHeaderSchema.extend({
  definition: formDefinitionSchema,
});

export const formIdSchema = z
  .string({ error: "Formulário inválido." })
  .trim()
  .min(1, "Formulário inválido.")
  .max(100, "Formulário inválido.");

const formStatusFilterValues = [...FORM_STATUS_VALUES, "all"] as const;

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

export const listFormsSchema = z.object({
  status: z.preprocess(
    (value) =>
      typeof value === "string" &&
      (formStatusFilterValues as readonly string[]).includes(value)
        ? value
        : "all",
    z.enum(formStatusFilterValues),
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
        FORM_LIST_DEFAULT_PAGE_SIZE,
        FORM_LIST_MAX_PAGE_SIZE,
      ),
    z.number().int().min(1).max(FORM_LIST_MAX_PAGE_SIZE),
  ),
});

export type CreateFormInput = z.infer<typeof createFormSchema>;
export type UpdateFormDraftInput = z.infer<typeof updateFormDraftSchema>;
export type ListFormsInput = z.infer<typeof listFormsSchema>;
export type FormDefinitionInput = z.infer<typeof formDefinitionSchema>;

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function parseNumberInput(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();

  if (trimmed === "") {
    return value;
  }

  const parsed = Number(trimmed);
  return Number.isNaN(parsed) ? value : parsed;
}

function createFieldResponseSchema(field: FormFieldDefinition): z.ZodTypeAny {
  switch (field.type) {
    case "TEXTO_CURTO":
      return z
        .string({ error: "Informe um texto." })
        .trim()
        .min(1, "Preencha este campo.")
        .max(
          FORM_ANSWER_TEXTO_CURTO_MAX_LENGTH,
          `O texto deve ter no máximo ${FORM_ANSWER_TEXTO_CURTO_MAX_LENGTH} caracteres.`,
        );
    case "TEXTO_LONGO":
      return z
        .string({ error: "Informe um texto." })
        .trim()
        .min(1, "Preencha este campo.")
        .max(
          FORM_ANSWER_TEXTO_LONGO_MAX_LENGTH,
          `O texto deve ter no máximo ${FORM_ANSWER_TEXTO_LONGO_MAX_LENGTH} caracteres.`,
        );
    case "NUMERO":
      return z.preprocess(
        parseNumberInput,
        z
          .number({ error: "Informe um número válido." })
          .refine(Number.isFinite, "Informe um número válido."),
      );
    case "DATA":
      return z
        .string({ error: "Informe uma data válida." })
        .trim()
        .refine(isValidDateOnly, "Informe uma data válida (AAAA-MM-DD).");
    case "SELECAO_UNICA": {
      const optionIds = new Set(
        (field.options ?? []).map((option) => option.id),
      );

      return z
        .string({ error: "Selecione uma opção." })
        .trim()
        .refine((value) => optionIds.has(value), "Selecione uma opção válida.");
    }
    case "SELECAO_MULTIPLA": {
      const optionIds = new Set(
        (field.options ?? []).map((option) => option.id),
      );

      return z
        .array(
          z
            .string({ error: "Selecione uma opção válida." })
            .trim()
            .refine(
              (value) => optionIds.has(value),
              "Selecione uma opção válida.",
            ),
          { error: "Selecione ao menos uma opção." },
        )
        .min(1, "Selecione ao menos uma opção.")
        .max(field.options?.length ?? 0, "Quantidade de opções inválida.")
        .refine(
          (values) => new Set(values).size === values.length,
          "Não repita opções.",
        );
    }
    case "SIM_NAO":
      return z.boolean({ error: "Selecione sim ou não." });
    case "CPF":
      return z
        .string({ error: "Informe um CPF válido." })
        .trim()
        .max(30, "Informe um CPF válido.")
        .refine(isValidCpf, "Informe um CPF válido.")
        .transform((value) => value.replace(/\D/g, ""));
    case "CNPJ":
      return z
        .string({ error: "Informe um CNPJ válido." })
        .trim()
        .max(30, "Informe um CNPJ válido.")
        .refine(isValidCnpj, "Informe um CNPJ válido.")
        .transform((value) => value.replace(/\D/g, ""));
    case "EMAIL":
      return z
        .string({ error: "Informe um e-mail válido." })
        .trim()
        .max(254, "O e-mail deve ter no máximo 254 caracteres.")
        .toLowerCase()
        .pipe(z.email({ error: "Informe um e-mail válido." }));
    case "TELEFONE":
      return z
        .string({ error: "Informe um telefone válido com DDD." })
        .trim()
        .max(30, "O telefone deve ter no máximo 30 caracteres.")
        .transform((value, ctx) => {
          const phone = normalizePhoneNumber(value);

          if (!phone) {
            ctx.addIssue({
              code: "custom",
              message: "Informe um telefone válido com DDD.",
            });
            return z.NEVER;
          }

          return phone;
        });
    case "ARQUIVO":
      return z
        .array(
          z
            .string({ error: "Arquivo inválido." })
            .trim()
            .min(1, "Arquivo inválido.")
            .max(FORM_ANSWER_ARQUIVO_REFERENCE_MAX_LENGTH, "Arquivo inválido."),
          { error: "Arquivo inválido." },
        )
        .min(1, "Envie ao menos um arquivo.")
        .max(
          UPLOAD_MAX_FILES_PER_FIELD,
          `Envie no máximo ${UPLOAD_MAX_FILES_PER_FIELD} arquivos por campo.`,
        )
        .refine(
          (values) => new Set(values).size === values.length,
          "Arquivo repetido.",
        );
  }
}

function makeOptionalResponseSchema(schema: z.ZodTypeAny): z.ZodTypeAny {
  return z.preprocess((value) => {
    if (value === undefined || value === null) {
      return undefined;
    }

    if (typeof value === "string" && value.trim() === "") {
      return undefined;
    }

    if (Array.isArray(value) && value.length === 0) {
      return undefined;
    }

    return value;
  }, schema.optional());
}

/**
 * Gera, a partir de uma `FormVersion` publicada, o schema Zod que valida as
 * respostas dos clientes. Não muta a versão e nunca usa o rascunho do Form.
 * A tarefa 008 consumirá este schema ao receber submissões.
 */
export function buildFormResponseSchema(
  formVersion: Pick<FormVersion, "definition">,
): z.ZodType<Record<string, unknown>> {
  const definition = formDefinitionSchema.parse(formVersion.definition);
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of definition.fields) {
    const fieldSchema = createFieldResponseSchema(field);
    shape[field.id] = field.required
      ? fieldSchema
      : makeOptionalResponseSchema(fieldSchema);
  }

  const objectSchema = z.object(shape).strict();

  return objectSchema.superRefine((value, ctx) => {
    const encoded = new TextEncoder().encode(JSON.stringify(value));
    if (encoded.byteLength > FORM_RESPONSE_MAX_TOTAL_BYTES) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: "As respostas excedem o limite total permitido.",
      });
    }
  }) as unknown as z.ZodType<Record<string, unknown>>;
}

export type ParsedFormDefinition = FormDefinition;
