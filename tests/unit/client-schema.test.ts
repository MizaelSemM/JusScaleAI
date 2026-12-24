import { describe, expect, it } from "vitest";
import {
  clientFormSchema,
  createClientSchema,
  formatClientDocument,
  isValidCnpj,
  isValidCpf,
  listClientsSchema,
  updateClientSchema,
} from "@/lib/schemas/client";

const VALID_CPF = "529.982.247-25";
const VALID_CNPJ = "11.222.333/0001-81";

describe("validadores de CPF e CNPJ", () => {
  it("aceita CPF válido formatado ou somente dígitos", () => {
    expect(isValidCpf(VALID_CPF)).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("111.444.777-35")).toBe(true);
  });

  it("rejeita CPF com dígito verificador inválido, repetido ou formato inválido", () => {
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("5299822472")).toBe(false);
    expect(isValidCpf("529.982.247-2a")).toBe(false);
    expect(isValidCpf("")).toBe(false);
  });

  it("aceita CNPJ válido formatado ou somente dígitos", () => {
    expect(isValidCnpj(VALID_CNPJ)).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
  });

  it("rejeita CNPJ com dígito verificador inválido, repetido ou formato inválido", () => {
    expect(isValidCnpj("11.222.333/0001-80")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
    expect(isValidCnpj("1122233300018")).toBe(false);
    expect(isValidCnpj("11.222.333/0001-8x")).toBe(false);
  });
});

describe("lib/schemas/client", () => {
  it("normaliza CPF, telefone, e-mail e textos no cadastro de pessoa física", () => {
    const parsed = clientFormSchema.parse({
      personType: "FISICA",
      name: "  Maria Silva  ",
      email: "  Maria@Exemplo.COM ",
      phone: "+55 (11) 91234-5678",
      document: VALID_CPF,
      notes: "  Cliente VIP  ",
    });

    expect(parsed).toEqual({
      personType: "FISICA",
      name: "Maria Silva",
      email: "maria@exemplo.com",
      phone: "11912345678",
      document: "52998224725",
      notes: "Cliente VIP",
    });
  });

  it("normaliza CNPJ e converte campos opcionais vazios em null", () => {
    const parsed = clientFormSchema.parse({
      personType: "JURIDICA",
      name: "  Empresa Exemplo Ltda  ",
      email: "   ",
      phone: "",
      document: VALID_CNPJ,
      notes: "",
    });

    expect(parsed).toEqual({
      personType: "JURIDICA",
      name: "Empresa Exemplo Ltda",
      email: null,
      phone: null,
      document: "11222333000181",
      notes: null,
    });

    const withoutOptional = clientFormSchema.parse({
      personType: "FISICA",
      name: "Ana Souza",
    });

    expect(withoutOptional.email).toBeNull();
    expect(withoutOptional.phone).toBeNull();
    expect(withoutOptional.document).toBeNull();
    expect(withoutOptional.notes).toBeNull();
  });

  it("aceita documento opcional e rejeita documento incompatível com o tipo de pessoa", () => {
    const withoutDocument = clientFormSchema.safeParse({
      personType: "FISICA",
      name: "Ana Souza",
      document: "",
    });
    expect(withoutDocument.success).toBe(true);
    expect(withoutDocument.success && withoutDocument.data.document).toBeNull();

    const cnpjForPessoaFisica = clientFormSchema.safeParse({
      personType: "FISICA",
      name: "Ana Souza",
      document: VALID_CNPJ,
    });
    expect(cnpjForPessoaFisica.success).toBe(false);
    expect(cnpjForPessoaFisica.error?.issues[0]?.path).toEqual(["document"]);
    expect(cnpjForPessoaFisica.error?.issues[0]?.message).toBe(
      "Informe um CPF válido.",
    );

    const cpfForPessoaJuridica = clientFormSchema.safeParse({
      personType: "JURIDICA",
      name: "Empresa Exemplo Ltda",
      document: VALID_CPF,
    });
    expect(cpfForPessoaJuridica.success).toBe(false);
    expect(cpfForPessoaJuridica.error?.issues[0]?.message).toBe(
      "Informe um CNPJ válido.",
    );

    const invalidDocument = clientFormSchema.safeParse({
      personType: "FISICA",
      name: "Ana Souza",
      document: "529.982.247-24",
    });
    expect(invalidDocument.success).toBe(false);
    expect(invalidDocument.error?.issues[0]?.message).toBe(
      "Informe um CPF válido.",
    );
  });

  it("valida telefone brasileiro com DDD e rejeita formatos inválidos", () => {
    expect(
      clientFormSchema.parse({
        personType: "FISICA",
        name: "Ana Souza",
        phone: "(11) 3456-7890",
      }).phone,
    ).toBe("1134567890");

    expect(
      clientFormSchema.parse({
        personType: "FISICA",
        name: "Ana Souza",
        phone: "55 (11) 91234-5678",
      }).phone,
    ).toBe("11912345678");

    for (const phone of [
      "123",
      "11111111111",
      "(11) 9123a-5678",
      "0000000000",
    ]) {
      const parsed = clientFormSchema.safeParse({
        personType: "FISICA",
        name: "Ana Souza",
        phone,
      });
      expect(parsed.success, phone).toBe(false);
    }
  });

  it("valida e-mail, nome, observações e limites de tamanho", () => {
    expect(
      clientFormSchema.safeParse({
        personType: "FISICA",
        name: "Ana Souza",
        email: "email-invalido",
      }).success,
    ).toBe(false);

    expect(
      clientFormSchema.safeParse({
        personType: "FISICA",
        name: " ",
      }).success,
    ).toBe(false);

    expect(
      clientFormSchema.safeParse({
        personType: "FISICA",
        name: "Ana Souza",
        notes: "x".repeat(2001),
      }).success,
    ).toBe(false);

    expect(
      clientFormSchema.safeParse({
        personType: "FISICA",
        name: "x".repeat(201),
      }).success,
    ).toBe(false);

    expect(
      clientFormSchema.safeParse({
        personType: "FISICA",
        name: "Ana Souza",
        email: `${"a".repeat(250)}@exemplo.com`,
      }).success,
    ).toBe(false);
  });

  it("não expõe organizationId no schema de entrada e descarta campos desconhecidos", () => {
    expect(Object.keys(clientFormSchema.shape)).not.toContain("organizationId");
    expect(createClientSchema).toBe(updateClientSchema);

    const parsed = clientFormSchema.parse({
      personType: "FISICA",
      name: "Ana Souza",
      organizationId: "org-de-outra-pessoa",
    });

    expect(parsed).not.toHaveProperty("organizationId");
  });

  it("normaliza a consulta de listagem e ignora filtros inválidos", () => {
    expect(listClientsSchema.parse({})).toEqual({
      search: "",
      status: "active",
      page: 1,
      pageSize: 10,
    });

    expect(
      listClientsSchema.parse({
        search: "  Maria  ",
        status: "archived",
        page: "2",
        pageSize: "25",
      }),
    ).toEqual({
      search: "Maria",
      status: "archived",
      page: 2,
      pageSize: 25,
    });

    expect(
      listClientsSchema.parse({
        status: "invalido",
        page: "0",
        pageSize: "999",
      }),
    ).toEqual({
      search: "",
      status: "active",
      page: 1,
      pageSize: 10,
    });

    expect(
      listClientsSchema.safeParse({ search: "x".repeat(101) }).success,
    ).toBe(false);
  });

  it("formata documentos apenas para exibição", () => {
    expect(formatClientDocument("FISICA", "52998224725")).toBe(
      "529.982.247-25",
    );
    expect(formatClientDocument("JURIDICA", "11222333000181")).toBe(
      "11.222.333/0001-81",
    );
    expect(formatClientDocument("FISICA", null)).toBeNull();
  });
});
