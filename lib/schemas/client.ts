import { z } from "zod";

const DOCUMENT_ALLOWED_CHARACTERS = /^[\d.\-/\s]+$/;

function normalizeDocumentInput(value: string): string | null {
  const trimmed = value.trim();

  if (!DOCUMENT_ALLOWED_CHARACTERS.test(trimmed)) {
    return null;
  }

  const digits = trimmed.replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

export function isValidCpf(value: string): boolean {
  const digits = normalizeDocumentInput(value);

  if (digits === null || digits.length !== 11) {
    return false;
  }

  if (/^(\d)\1{10}$/.test(digits)) {
    return false;
  }

  const calculateDigit = (length: number) => {
    let sum = 0;

    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * (length + 1 - index);
    }

    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  if (calculateDigit(9) !== Number(digits[9])) {
    return false;
  }

  return calculateDigit(10) === Number(digits[10]);
}

export function isValidCnpj(value: string): boolean {
  const digits = normalizeDocumentInput(value);

  if (digits === null || digits.length !== 14) {
    return false;
  }

  if (/^(\d)\1{13}$/.test(digits)) {
    return false;
  }

  const firstWeights = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const secondWeights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  const calculateDigit = (weights: number[]) => {
    const sum = weights.reduce(
      (total, weight, index) => total + Number(digits[index]) * weight,
      0,
    );
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  if (calculateDigit(firstWeights) !== Number(digits[12])) {
    return false;
  }

  return calculateDigit(secondWeights) === Number(digits[13]);
}

export function formatCpf(value: string): string {
  const digits = value.replace(/\D/g, "");

  if (digits.length !== 11) {
    return value;
  }

  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function formatCnpj(value: string): string {
  const digits = value.replace(/\D/g, "");

  if (digits.length !== 14) {
    return value;
  }

  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function normalizePhoneNumber(value: string): string | null {
  if (!/^[\d\s()+\-.]+$/.test(value)) {
    return null;
  }

  let digits = value.replace(/\D/g, "");

  if (
    (digits.length === 12 || digits.length === 13) &&
    digits.startsWith("55")
  ) {
    digits = digits.slice(2);
  }

  if (
    (digits.length !== 10 && digits.length !== 11) ||
    /^(\d)\1+$/.test(digits)
  ) {
    return null;
  }

  return digits;
}

export function formatClientDocument(
  personType: "FISICA" | "JURIDICA",
  document: string | null | undefined,
): string | null {
  if (!document) {
    return null;
  }

  return personType === "FISICA" ? formatCpf(document) : formatCnpj(document);
}

function optionalTextToNull(value: unknown): unknown {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === "string" && value.trim() === "") {
    return null;
  }

  return value;
}

const optionalEmailField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(254, "O e-mail deve ter no máximo 254 caracteres.")
    .toLowerCase()
    .pipe(z.email({ error: "Informe um e-mail válido." }))
    .nullable(),
);

const optionalPhoneField = z.preprocess(
  optionalTextToNull,
  z
    .string()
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
    })
    .nullable(),
);

const optionalDocumentField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(32, "O documento deve ter no máximo 32 caracteres.")
    .transform((value, ctx) => {
      const digits = normalizeDocumentInput(value);

      if (digits === null) {
        ctx.addIssue({
          code: "custom",
          message: "Informe um CPF ou CNPJ válido.",
        });
        return z.NEVER;
      }

      return digits;
    })
    .nullable(),
);

const optionalNotesField = z.preprocess(
  optionalTextToNull,
  z
    .string()
    .trim()
    .max(2000, "As observações devem ter no máximo 2000 caracteres.")
    .nullable(),
);

const personTypeField = z.enum(["FISICA", "JURIDICA"], {
  error: "Selecione o tipo de pessoa.",
});

const nameField = z
  .string({ error: "Informe o nome do cliente." })
  .trim()
  .min(2, "O nome deve ter pelo menos 2 caracteres.")
  .max(200, "O nome deve ter no máximo 200 caracteres.");

export const clientFormSchema = z
  .object({
    personType: personTypeField,
    name: nameField,
    email: optionalEmailField,
    phone: optionalPhoneField,
    document: optionalDocumentField,
    notes: optionalNotesField,
  })
  .superRefine((data, ctx) => {
    if (!data.document) {
      return;
    }

    if (data.personType === "FISICA" && !isValidCpf(data.document)) {
      ctx.addIssue({
        code: "custom",
        path: ["document"],
        message: "Informe um CPF válido.",
      });
      return;
    }

    if (data.personType === "JURIDICA" && !isValidCnpj(data.document)) {
      ctx.addIssue({
        code: "custom",
        path: ["document"],
        message: "Informe um CNPJ válido.",
      });
    }
  });

export const createClientSchema = clientFormSchema;
export const updateClientSchema = clientFormSchema;

export type ClientFormInput = z.infer<typeof clientFormSchema>;

export const clientIdSchema = z
  .string({ error: "Cliente inválido." })
  .trim()
  .min(1, "Cliente inválido.")
  .max(100, "Cliente inválido.");

export const CLIENT_LIST_DEFAULT_PAGE_SIZE = 10;
export const CLIENT_LIST_MAX_PAGE_SIZE = 50;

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

export const listClientsSchema = z.object({
  search: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() : ""),
    z.string().max(100, "A busca deve ter no máximo 100 caracteres."),
  ),
  status: z.preprocess(
    (value) => (value === "archived" || value === "active" ? value : "active"),
    z.enum(["active", "archived"]),
  ),
  page: z.preprocess(
    (value) => toPositiveInteger(value, 1),
    z.number().int().min(1),
  ),
  pageSize: z.preprocess(
    (value) =>
      toPositiveInteger(
        value,
        CLIENT_LIST_DEFAULT_PAGE_SIZE,
        CLIENT_LIST_MAX_PAGE_SIZE,
      ),
    z.number().int().min(1).max(CLIENT_LIST_MAX_PAGE_SIZE),
  ),
});

export type ListClientsInput = z.infer<typeof listClientsSchema>;
