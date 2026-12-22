import { describe, expect, it } from "vitest";
import {
  FORM_FIELD_TYPE_RULES,
  FORM_MAX_FIELDS,
  validateFormDefinition,
} from "@/lib/forms/field-types";
import { buildFormResponseSchema } from "@/lib/schemas/form";
import {
  createFormSchema,
  formDefinitionSchema,
  listFormsSchema,
  updateFormDraftSchema,
} from "@/lib/schemas/form";

const VALID_CPF = "529.982.247-25";
const VALID_CNPJ = "11.222.333/0001-81";

const selectionField = {
  id: "area-atuacao",
  type: "SELECAO_UNICA" as const,
  label: "  Área de atuação  ",
  helpText: "  Escolha a principal  ",
  required: true,
  order: 0,
  options: [
    { id: "previdenciario", label: " Previdenciário " },
    { id: "trabalhista", label: "Trabalhista" },
  ],
};

const simpleField = {
  id: "nome-completo",
  type: "TEXTO_CURTO" as const,
  label: "Nome completo",
  helpText: "",
  required: true,
  order: 1,
};

function responseVersion(definition: unknown) {
  return { definition } as Parameters<typeof buildFormResponseSchema>[0];
}

describe("lib/forms/field-types — regras por tipo", () => {
  it("exige opções somente nos tipos de seleção", () => {
    const selectionTypes = ["SELECAO_UNICA", "SELECAO_MULTIPLA"];

    for (const [type, rule] of Object.entries(FORM_FIELD_TYPE_RULES)) {
      const requiresOptions = selectionTypes.includes(type);

      expect(rule.requiresOptions, type).toBe(requiresOptions);
      expect(rule.minOptions).toBe(requiresOptions ? 2 : 0);
      expect(rule.maxOptions).toBe(requiresOptions ? 50 : 0);
    }
  });

  it("valida e normaliza uma definição correta", () => {
    const result = validateFormDefinition({
      fields: [selectionField, simpleField],
    });

    expect(result.success).toBe(true);

    if (!result.success) {
      return;
    }

    expect(result.data.fields).toEqual([
      {
        id: "area-atuacao",
        type: "SELECAO_UNICA",
        label: "Área de atuação",
        helpText: "Escolha a principal",
        required: true,
        order: 0,
        options: [
          { id: "previdenciario", label: "Previdenciário" },
          { id: "trabalhista", label: "Trabalhista" },
        ],
      },
      {
        id: "nome-completo",
        type: "TEXTO_CURTO",
        label: "Nome completo",
        helpText: null,
        required: true,
        order: 1,
      },
    ]);
  });

  it("aceita rascunho sem campos, mas rejeita estrutura desconhecida", () => {
    expect(validateFormDefinition({ fields: [] })).toEqual({
      success: true,
      data: { fields: [] },
    });
    expect(
      validateFormDefinition({ fields: [], organizationId: "x" }).success,
    ).toBe(false);
    expect(validateFormDefinition({}).success).toBe(false);
    expect(validateFormDefinition({ fields: "x" }).success).toBe(false);
  });

  it("rejeita seleção sem pelo menos duas opções e opções em campo comum", () => {
    const withoutOptions = validateFormDefinition({
      fields: [{ ...selectionField, options: undefined }],
    });
    expect(withoutOptions.success).toBe(false);

    const singleOption = validateFormDefinition({
      fields: [
        {
          ...selectionField,
          options: [{ id: "unica", label: "Única" }],
        },
      ],
    });
    expect(singleOption.success).toBe(false);

    const tooManyOptions = validateFormDefinition({
      fields: [
        {
          ...selectionField,
          options: Array.from({ length: 51 }, (_, index) => ({
            id: `opcao-${index}`,
            label: `Opção ${index}`,
          })),
        },
      ],
    });
    expect(tooManyOptions.success).toBe(false);

    const optionsOnText = validateFormDefinition({
      fields: [
        {
          ...simpleField,
          options: [{ id: "a", label: "A" }],
        },
      ],
    });
    expect(optionsOnText.success).toBe(false);

    const emptyOptionsOnText = validateFormDefinition({
      fields: [{ ...simpleField, options: [] }],
    });
    expect(emptyOptionsOnText.success).toBe(true);
  });

  it("rejeita ids/ordens duplicados, limite de campos, rótulos e tipos inválidos", () => {
    expect(
      validateFormDefinition({
        fields: [simpleField, { ...simpleField, order: 2 }],
      }).success,
    ).toBe(false);

    expect(
      validateFormDefinition({
        fields: [simpleField, { ...simpleField, id: "outro" }],
      }).success,
    ).toBe(false);

    expect(
      validateFormDefinition({
        fields: [
          {
            ...selectionField,
            options: [
              { id: "a", label: "A" },
              { id: "a", label: "B" },
            ],
          },
        ],
      }).success,
    ).toBe(false);

    expect(
      validateFormDefinition({
        fields: [{ ...simpleField, label: "   " }],
      }).success,
    ).toBe(false);

    expect(
      validateFormDefinition({
        fields: [{ ...simpleField, type: "ASSINATURA" }],
      }).success,
    ).toBe(false);

    expect(
      validateFormDefinition({
        fields: [{ ...simpleField, id: "id inválido!" }],
      }).success,
    ).toBe(false);

    const tooManyFields = validateFormDefinition({
      fields: Array.from({ length: FORM_MAX_FIELDS + 1 }, (_, index) => ({
        ...simpleField,
        id: `campo-${index}`,
        order: index,
      })),
    });
    expect(tooManyFields.success).toBe(false);

    const overLimit = validateFormDefinition({
      fields: [
        {
          ...simpleField,
          label: "x".repeat(201),
        },
      ],
    });
    expect(overLimit.success).toBe(false);
  });
});

describe("lib/schemas/form — schemas de entrada", () => {
  it("formDefinitionSchema valida opções, rejeita chaves extras e duplicidades", () => {
    const parsed = formDefinitionSchema.parse({
      fields: [selectionField, simpleField],
    });

    expect(parsed.fields[0]?.options?.[0]).toEqual({
      id: "previdenciario",
      label: "Previdenciário",
    });

    expect(
      formDefinitionSchema.safeParse({
        fields: [selectionField],
        organizationId: "org-outra",
      }).success,
    ).toBe(false);

    expect(
      formDefinitionSchema.safeParse({
        fields: [{ ...selectionField, options: [] }],
      }).success,
    ).toBe(false);

    expect(
      formDefinitionSchema.safeParse({
        fields: [
          { ...simpleField, order: 0 },
          { ...simpleField, id: "outro", order: 0 },
        ],
      }).success,
    ).toBe(false);

    expect(
      formDefinitionSchema.safeParse({
        fields: [{ ...simpleField, extra: true }],
      }).success,
    ).toBe(false);
  });

  it("createFormSchema aplica defaults, normaliza cabeçalho e ignora organizationId", () => {
    const parsed = createFormSchema.parse({
      name: "  Coleta previdenciária  ",
      description: "   ",
      area: " Previdenciário ",
      organizationId: "org-forjada",
    });

    expect(parsed).toEqual({
      name: "Coleta previdenciária",
      description: null,
      area: "Previdenciário",
      definition: { fields: [] },
    });

    expect(createFormSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(
      createFormSchema.safeParse({
        name: "Formulário",
        definition: { fields: [{ ...simpleField, type: "SELECAO_UNICA" }] },
      }).success,
    ).toBe(false);
  });

  it("updateFormDraftSchema exige definição e aceita cabeçalho opcional vazio", () => {
    expect(
      updateFormDraftSchema.parse({
        name: "Formulário",
        description: "",
        area: "",
        definition: { fields: [] },
      }),
    ).toEqual({
      name: "Formulário",
      description: null,
      area: null,
      definition: { fields: [] },
    });

    expect(
      updateFormDraftSchema.safeParse({ name: "Formulário" }).success,
    ).toBe(false);
  });

  it("listFormsSchema aplica defaults tolerantes e limites", () => {
    expect(listFormsSchema.parse({})).toEqual({
      status: "all",
      search: "",
      page: 1,
      pageSize: 10,
    });

    expect(
      listFormsSchema.parse({
        status: "PUBLICADO",
        search: "  pensão  ",
        page: "3",
        pageSize: "25",
      }),
    ).toEqual({
      status: "PUBLICADO",
      search: "pensão",
      page: 3,
      pageSize: 25,
    });

    expect(
      listFormsSchema.parse({
        status: "INVALIDO",
        page: "0",
        pageSize: "999",
      }),
    ).toEqual({
      status: "all",
      search: "",
      page: 1,
      pageSize: 10,
    });

    expect(listFormsSchema.safeParse({ search: "x".repeat(101) }).success).toBe(
      false,
    );
  });
});

describe("lib/schemas/form — respostas geradas a partir da versão", () => {
  const fullDefinition = {
    fields: [
      {
        id: "texto-curto",
        type: "TEXTO_CURTO",
        label: "Nome",
        helpText: null,
        required: true,
        order: 0,
      },
      {
        id: "texto-longo",
        type: "TEXTO_LONGO",
        label: "Relato",
        helpText: null,
        required: false,
        order: 1,
      },
      {
        id: "numero",
        type: "NUMERO",
        label: "Idade",
        helpText: null,
        required: true,
        order: 2,
      },
      {
        id: "data",
        type: "DATA",
        label: "Data do fato",
        helpText: null,
        required: true,
        order: 3,
      },
      {
        id: "unica",
        type: "SELECAO_UNICA",
        label: "Tipo",
        helpText: null,
        required: true,
        order: 4,
        options: [
          { id: "opcao-a", label: "A" },
          { id: "opcao-b", label: "B" },
        ],
      },
      {
        id: "multipla",
        type: "SELECAO_MULTIPLA",
        label: "Documentos",
        helpText: null,
        required: true,
        order: 5,
        options: [
          { id: "doc-a", label: "A" },
          { id: "doc-b", label: "B" },
          { id: "doc-c", label: "C" },
        ],
      },
      {
        id: "sim-nao",
        type: "SIM_NAO",
        label: "Possui laudo?",
        helpText: null,
        required: false,
        order: 6,
      },
      {
        id: "cpf",
        type: "CPF",
        label: "CPF",
        helpText: null,
        required: false,
        order: 7,
      },
      {
        id: "cnpj",
        type: "CNPJ",
        label: "CNPJ",
        helpText: null,
        required: false,
        order: 8,
      },
      {
        id: "email",
        type: "EMAIL",
        label: "E-mail",
        helpText: null,
        required: false,
        order: 9,
      },
      {
        id: "telefone",
        type: "TELEFONE",
        label: "Telefone",
        helpText: null,
        required: false,
        order: 10,
      },
      {
        id: "arquivo",
        type: "ARQUIVO",
        label: "Documento",
        helpText: null,
        required: false,
        order: 11,
      },
    ],
  };

  const validAnswers = {
    "texto-curto": "  Maria Silva ",
    "texto-longo": "Relato dos fatos",
    numero: "42",
    data: "2026-12-20",
    unica: "opcao-a",
    multipla: ["doc-a", "doc-c"],
    "sim-nao": true,
    cpf: VALID_CPF,
    cnpj: VALID_CNPJ,
    email: "  Maria@Exemplo.COM ",
    telefone: "+55 (11) 91234-5678",
    arquivo: ["referencia-arquivo"],
  };

  it("valida e normaliza respostas de todos os tipos", () => {
    const schema = buildFormResponseSchema(responseVersion(fullDefinition));
    const parsed = schema.parse(validAnswers);

    expect(parsed).toEqual({
      "texto-curto": "Maria Silva",
      "texto-longo": "Relato dos fatos",
      numero: 42,
      data: "2026-12-20",
      unica: "opcao-a",
      multipla: ["doc-a", "doc-c"],
      "sim-nao": true,
      cpf: "52998224725",
      cnpj: "11222333000181",
      email: "maria@exemplo.com",
      telefone: "11912345678",
      arquivo: ["referencia-arquivo"],
    });
  });

  it("permite campos opcionais ausentes, vazios ou nulos e rejeita obrigatórios vazios", () => {
    const schema = buildFormResponseSchema(responseVersion(fullDefinition));

    expect(
      schema.parse({
        "texto-curto": "Maria",
        numero: 30,
        data: "2026-01-01",
        unica: "opcao-b",
        multipla: ["doc-b"],
        "texto-longo": "   ",
        "sim-nao": null,
        cpf: "",
        cnpj: undefined,
        email: "",
        telefone: "",
        arquivo: [],
      }),
    ).toEqual({
      "texto-curto": "Maria",
      numero: 30,
      data: "2026-01-01",
      unica: "opcao-b",
      multipla: ["doc-b"],
    });

    expect(() =>
      schema.parse({
        numero: 30,
        data: "2026-01-01",
        unica: "opcao-b",
        multipla: ["doc-b"],
      }),
    ).toThrow();
    expect(() =>
      schema.parse({
        ...validAnswers,
        "texto-curto": "   ",
      }),
    ).toThrow();
    expect(() =>
      schema.parse({ ...validAnswers, numero: "não é número" }),
    ).toThrow();
    expect(() =>
      schema.parse({ ...validAnswers, numero: Number.POSITIVE_INFINITY }),
    ).toThrow();
  });

  it("rejeita formatos inválidos por tipo e campos desconhecidos", () => {
    const schema = buildFormResponseSchema(responseVersion(fullDefinition));

    const invalidCases: Array<Record<string, unknown>> = [
      { ...validAnswers, data: "31/12/2026" },
      { ...validAnswers, data: "2026-02-30" },
      { ...validAnswers, unica: "nao-existe" },
      { ...validAnswers, multipla: [] },
      { ...validAnswers, multipla: ["doc-a", "doc-a"] },
      { ...validAnswers, multipla: ["doc-x"] },
      { ...validAnswers, multipla: "doc-a" },
      { ...validAnswers, "sim-nao": "sim" },
      { ...validAnswers, cpf: "111.111.111-11" },
      { ...validAnswers, cnpj: "11.222.333/0001-80" },
      { ...validAnswers, email: "email-invalido" },
      { ...validAnswers, telefone: "123" },
      { ...validAnswers, arquivo: "referencia-arquivo" },
      { ...validAnswers, arquivo: ["a", "a"] },
      { ...validAnswers, "texto-curto": "x".repeat(501) },
      { ...validAnswers, "texto-longo": "x".repeat(5001) },
      { ...validAnswers, "campo-extra": "x" },
    ];

    for (const attempt of invalidCases) {
      expect(schema.safeParse(attempt).success).toBe(false);
    }

    const requiredFileSchema = buildFormResponseSchema(
      responseVersion({
        fields: [
          {
            id: "arquivo",
            type: "ARQUIVO",
            label: "Documento",
            helpText: null,
            required: true,
            order: 0,
          },
        ],
      }),
    );
    expect(requiredFileSchema.safeParse({ arquivo: ["   "] }).success).toBe(
      false,
    );
    expect(requiredFileSchema.safeParse({ arquivo: [] }).success).toBe(false);
    expect(requiredFileSchema.safeParse({ arquivo: "ref" }).success).toBe(
      false,
    );
    expect(
      requiredFileSchema.safeParse({ arquivo: ["a", "b", "c", "d", "e", "f"] })
        .success,
    ).toBe(false);
  });

  it("limita o tamanho total das respostas a 64 KB", () => {
    const fields = Array.from({ length: 14 }, (_, index) => ({
      id: `campo-${index}`,
      type: "TEXTO_LONGO" as const,
      label: `Campo ${index}`,
      helpText: null,
      required: true,
      order: index,
    }));
    const schema = buildFormResponseSchema(responseVersion({ fields }));
    const answers = Object.fromEntries(
      fields.map((field) => [field.id, "x".repeat(5000)]),
    );

    expect(schema.safeParse(answers).success).toBe(false);

    const twelveFields = buildFormResponseSchema(
      responseVersion({ fields: fields.slice(0, 12) }),
    );
    const twelveAnswers = Object.fromEntries(
      fields.slice(0, 12).map((field) => [field.id, "x".repeat(5000)]),
    );
    expect(twelveFields.safeParse(twelveAnswers).success).toBe(true);
  });

  it("gera o schema a partir da definição da versão publicada, não do rascunho", () => {
    const version = {
      definition: {
        fields: [
          {
            id: "pergunta-v1",
            type: "TEXTO_CURTO",
            label: "Pergunta v1",
            helpText: null,
            required: true,
            order: 0,
          },
        ],
      },
    } as Parameters<typeof buildFormResponseSchema>[0];

    const schema = buildFormResponseSchema(version);

    expect(schema.parse({ "pergunta-v1": "Resposta" })).toEqual({
      "pergunta-v1": "Resposta",
    });
    expect(schema.safeParse({ "pergunta-v2": "Resposta" }).success).toBe(false);
    expect(() =>
      buildFormResponseSchema(
        responseVersion({
          fields: [{ id: "x", type: "SELECAO_UNICA", label: "X" }],
        }),
      ),
    ).toThrow();
  });
});
