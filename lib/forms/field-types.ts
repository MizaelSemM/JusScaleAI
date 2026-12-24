export const FORM_FIELD_TYPES = [
  "TEXTO_CURTO",
  "TEXTO_LONGO",
  "NUMERO",
  "DATA",
  "SELECAO_UNICA",
  "SELECAO_MULTIPLA",
  "SIM_NAO",
  "CPF",
  "CNPJ",
  "EMAIL",
  "TELEFONE",
  "ARQUIVO",
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export const FORM_FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  TEXTO_CURTO: "Texto curto",
  TEXTO_LONGO: "Texto longo",
  NUMERO: "Número",
  DATA: "Data",
  SELECAO_UNICA: "Seleção única",
  SELECAO_MULTIPLA: "Seleção múltipla",
  SIM_NAO: "Sim/Não",
  CPF: "CPF",
  CNPJ: "CNPJ",
  EMAIL: "E-mail",
  TELEFONE: "Telefone",
  ARQUIVO: "Arquivo",
};

export const FORM_MAX_FIELDS = 50;
export const FORM_FIELD_ID_MAX_LENGTH = 64;
export const FORM_FIELD_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
export const FORM_FIELD_LABEL_MAX_LENGTH = 200;
export const FORM_FIELD_HELP_TEXT_MAX_LENGTH = 500;
export const FORM_FIELD_OPTION_LABEL_MAX_LENGTH = 200;
export const FORM_FIELD_MIN_OPTIONS = 2;
export const FORM_FIELD_MAX_OPTIONS = 50;
export const FORM_FIELD_MAX_ORDER = 10000;

export type FormFieldTypeRule = {
  requiresOptions: boolean;
  minOptions: number;
  maxOptions: number;
};

function selectionRule(): FormFieldTypeRule {
  return {
    requiresOptions: true,
    minOptions: FORM_FIELD_MIN_OPTIONS,
    maxOptions: FORM_FIELD_MAX_OPTIONS,
  };
}

const NO_OPTIONS_RULE: FormFieldTypeRule = {
  requiresOptions: false,
  minOptions: 0,
  maxOptions: 0,
};

export const FORM_FIELD_TYPE_RULES: Record<FormFieldType, FormFieldTypeRule> = {
  TEXTO_CURTO: NO_OPTIONS_RULE,
  TEXTO_LONGO: NO_OPTIONS_RULE,
  NUMERO: NO_OPTIONS_RULE,
  DATA: NO_OPTIONS_RULE,
  SELECAO_UNICA: selectionRule(),
  SELECAO_MULTIPLA: selectionRule(),
  SIM_NAO: NO_OPTIONS_RULE,
  CPF: NO_OPTIONS_RULE,
  CNPJ: NO_OPTIONS_RULE,
  EMAIL: NO_OPTIONS_RULE,
  TELEFONE: NO_OPTIONS_RULE,
  ARQUIVO: NO_OPTIONS_RULE,
};

export type FormFieldOption = {
  id: string;
  label: string;
};

export type FormFieldDefinition = {
  id: string;
  type: FormFieldType;
  label: string;
  helpText: string | null;
  required: boolean;
  order: number;
  options?: FormFieldOption[];
};

export type FormDefinition = {
  fields: FormFieldDefinition[];
};

export type FormDefinitionValidationResult =
  | { success: true; data: FormDefinition }
  | { success: false; errors: string[] };

export function isFormFieldType(value: unknown): value is FormFieldType {
  return (
    typeof value === "string" &&
    (FORM_FIELD_TYPES as readonly string[]).includes(value)
  );
}

export function getFormFieldTypeRule(type: FormFieldType): FormFieldTypeRule {
  return FORM_FIELD_TYPE_RULES[type];
}

export function isValidFormFieldId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= FORM_FIELD_ID_MAX_LENGTH &&
    FORM_FIELD_ID_PATTERN.test(value)
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function hasOnlyKeys(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
): boolean {
  return Object.keys(value).every((key) => allowedKeys.includes(key));
}

const FIELD_KEYS = [
  "id",
  "type",
  "label",
  "helpText",
  "required",
  "order",
  "options",
] as const;
const OPTION_KEYS = ["id", "label"] as const;

/**
 * Validação pura da definição do formulário (sem banco, sem confiar no
 * navegador). É reutilizada pelo serviço/schema Zod e testada isoladamente.
 */
export function validateFormDefinition(
  input: unknown,
): FormDefinitionValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(input) || !hasOnlyKeys(input, ["fields"])) {
    return {
      success: false,
      errors: ["A definição deve conter somente a lista de campos."],
    };
  }

  if (!Array.isArray(input.fields)) {
    return {
      success: false,
      errors: ["A lista de campos da definição é obrigatória."],
    };
  }

  if (input.fields.length > FORM_MAX_FIELDS) {
    errors.push(`O formulário pode ter no máximo ${FORM_MAX_FIELDS} campos.`);
  }

  const fields: FormFieldDefinition[] = [];
  const seenFieldIds = new Set<string>();
  const seenOrders = new Set<number>();

  input.fields.forEach((rawField, index) => {
    const fieldLabel = `Campo ${index + 1}`;

    if (!isPlainObject(rawField) || !hasOnlyKeys(rawField, FIELD_KEYS)) {
      errors.push(`${fieldLabel}: formato inválido.`);
      return;
    }

    const id = typeof rawField.id === "string" ? rawField.id.trim() : "";

    if (!isValidFormFieldId(id)) {
      errors.push(
        `${fieldLabel}: o identificador deve usar letras, números, hífen ou sublinhado (até ${FORM_FIELD_ID_MAX_LENGTH} caracteres).`,
      );
    } else if (seenFieldIds.has(id)) {
      errors.push(`${fieldLabel}: identificador de campo repetido.`);
    } else {
      seenFieldIds.add(id);
    }

    const type = rawField.type;

    if (!isFormFieldType(type)) {
      errors.push(`${fieldLabel}: tipo de campo inválido.`);
      return;
    }

    const label =
      typeof rawField.label === "string" ? rawField.label.trim() : "";

    if (label.length === 0 || label.length > FORM_FIELD_LABEL_MAX_LENGTH) {
      errors.push(
        `${fieldLabel}: o rótulo é obrigatório e deve ter no máximo ${FORM_FIELD_LABEL_MAX_LENGTH} caracteres.`,
      );
    }

    let helpText: string | null = null;

    if (rawField.helpText !== undefined && rawField.helpText !== null) {
      if (typeof rawField.helpText !== "string") {
        errors.push(`${fieldLabel}: texto de ajuda inválido.`);
      } else {
        const trimmedHelp = rawField.helpText.trim();

        if (trimmedHelp.length > FORM_FIELD_HELP_TEXT_MAX_LENGTH) {
          errors.push(
            `${fieldLabel}: o texto de ajuda deve ter no máximo ${FORM_FIELD_HELP_TEXT_MAX_LENGTH} caracteres.`,
          );
        } else if (trimmedHelp.length > 0) {
          helpText = trimmedHelp;
        }
      }
    }

    if (typeof rawField.required !== "boolean") {
      errors.push(`${fieldLabel}: obrigatoriedade inválida.`);
    }

    const order = rawField.order;

    if (
      typeof order !== "number" ||
      !Number.isInteger(order) ||
      order < 0 ||
      order > FORM_FIELD_MAX_ORDER
    ) {
      errors.push(`${fieldLabel}: ordem inválida.`);
    } else if (seenOrders.has(order)) {
      errors.push(`${fieldLabel}: ordem repetida.`);
    } else {
      seenOrders.add(order);
    }

    const rule = getFormFieldTypeRule(type);
    let options: FormFieldOption[] | undefined;

    if (rule.requiresOptions) {
      if (!Array.isArray(rawField.options)) {
        errors.push(
          `${fieldLabel}: campos de seleção exigem opções (entre ${rule.minOptions} e ${rule.maxOptions}).`,
        );
      } else if (
        rawField.options.length < rule.minOptions ||
        rawField.options.length > rule.maxOptions
      ) {
        errors.push(
          `${fieldLabel}: o campo deve ter entre ${rule.minOptions} e ${rule.maxOptions} opções.`,
        );
      } else {
        const parsedOptions: FormFieldOption[] = [];
        const seenOptionIds = new Set<string>();

        rawField.options.forEach((rawOption, optionIndex) => {
          const optionLabel = `${fieldLabel}, opção ${optionIndex + 1}`;

          if (
            !isPlainObject(rawOption) ||
            !hasOnlyKeys(rawOption, OPTION_KEYS)
          ) {
            errors.push(`${optionLabel}: formato inválido.`);
            return;
          }

          const optionId =
            typeof rawOption.id === "string" ? rawOption.id.trim() : "";
          const optionText =
            typeof rawOption.label === "string" ? rawOption.label.trim() : "";

          if (!isValidFormFieldId(optionId)) {
            errors.push(`${optionLabel}: identificador inválido.`);
          } else if (seenOptionIds.has(optionId)) {
            errors.push(`${optionLabel}: identificador de opção repetido.`);
          } else {
            seenOptionIds.add(optionId);
          }

          if (
            optionText.length === 0 ||
            optionText.length > FORM_FIELD_OPTION_LABEL_MAX_LENGTH
          ) {
            errors.push(
              `${optionLabel}: o rótulo é obrigatório e deve ter no máximo ${FORM_FIELD_OPTION_LABEL_MAX_LENGTH} caracteres.`,
            );
          }

          parsedOptions.push({ id: optionId, label: optionText });
        });

        options = parsedOptions;
      }
    } else if (
      rawField.options !== undefined &&
      rawField.options !== null &&
      !(Array.isArray(rawField.options) && rawField.options.length === 0)
    ) {
      errors.push(
        `${fieldLabel}: opções não são permitidas para este tipo de campo.`,
      );
    }

    fields.push({
      id,
      type,
      label,
      helpText,
      required: rawField.required === true,
      order: typeof order === "number" ? order : index,
      ...(options ? { options } : {}),
    });
  });

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return { success: true, data: { fields } };
}
