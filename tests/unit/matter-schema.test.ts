import { describe, expect, it } from "vitest";
import {
  changeMatterStatusSchema,
  createMatterSchema,
  listMattersSchema,
  matterDetailsSchema,
  matterIdSchema,
  matterStatusSchema,
  updateMatterSchema,
} from "@/lib/schemas/matter";

describe("lib/schemas/matter", () => {
  it("normaliza o cadastro de atendimento e exige cliente", () => {
    const parsed = createMatterSchema.parse({
      clientId: "  client-1  ",
      title: "  Revisão de contrato  ",
      description: "  Analisar cláusulas  ",
      area: "  Trabalhista  ",
    });

    expect(parsed).toEqual({
      clientId: "client-1",
      title: "Revisão de contrato",
      description: "Analisar cláusulas",
      area: "Trabalhista",
    });

    const emptyOptional = createMatterSchema.parse({
      clientId: "client-1",
      title: "Ação previdenciária",
      description: "   ",
      area: "",
    });
    expect(emptyOptional.description).toBeNull();
    expect(emptyOptional.area).toBeNull();

    const withoutOptional = createMatterSchema.parse({
      clientId: "client-1",
      title: "Atendimento inicial",
    });
    expect(withoutOptional.description).toBeNull();
    expect(withoutOptional.area).toBeNull();
  });

  it("rejeita entrada inválida, limites e descarta organizationId", () => {
    expect(
      createMatterSchema.safeParse({
        clientId: "",
        title: "Atendimento",
      }).success,
    ).toBe(false);
    expect(
      createMatterSchema.safeParse({
        clientId: "client-1",
        title: " A ",
      }).success,
    ).toBe(false);
    expect(
      createMatterSchema.safeParse({
        clientId: "client-1",
        title: "x".repeat(201),
      }).success,
    ).toBe(false);
    expect(
      createMatterSchema.safeParse({
        clientId: "client-1",
        title: "Atendimento",
        description: "x".repeat(4001),
      }).success,
    ).toBe(false);
    expect(
      createMatterSchema.safeParse({
        clientId: "client-1",
        title: "Atendimento",
        area: "x".repeat(101),
      }).success,
    ).toBe(false);

    const parsed = createMatterSchema.parse({
      clientId: "client-1",
      title: "Atendimento",
      organizationId: "org-de-outra-pessoa",
      status: "CONCLUIDO",
    });

    expect(Object.keys(createMatterSchema.shape)).not.toContain(
      "organizationId",
    );
    expect(parsed).not.toHaveProperty("organizationId");
    expect(parsed).not.toHaveProperty("status");
    expect(Object.keys(matterDetailsSchema.shape)).toHaveLength(3);
    expect(updateMatterSchema).toBe(matterDetailsSchema);
  });

  it("valida id, status e troca de status", () => {
    expect(matterIdSchema.parse("  matter-1 ")).toBe("matter-1");
    expect(matterIdSchema.safeParse(" ").success).toBe(false);

    for (const status of [
      "ABERTO",
      "EM_ANDAMENTO",
      "AGUARDANDO_CLIENTE",
      "CONCLUIDO",
      "ARQUIVADO",
    ]) {
      expect(matterStatusSchema.parse(status)).toBe(status);
    }
    expect(matterStatusSchema.safeParse("INVALIDO").success).toBe(false);
    expect(changeMatterStatusSchema.parse({ status: "CONCLUIDO" })).toEqual({
      status: "CONCLUIDO",
    });
  });

  it("normaliza filtros de listagem com defaults tolerantes", () => {
    expect(listMattersSchema.parse({})).toEqual({
      clientId: undefined,
      status: "all",
      search: "",
      page: 1,
      pageSize: 10,
    });

    expect(
      listMattersSchema.parse({
        clientId: "  client-1  ",
        status: "EM_ANDAMENTO",
        search: "  contrato ",
        page: "2",
        pageSize: "25",
      }),
    ).toEqual({
      clientId: "client-1",
      status: "EM_ANDAMENTO",
      search: "contrato",
      page: 2,
      pageSize: 25,
    });

    expect(
      listMattersSchema.parse({
        clientId: "   ",
        status: "status-invalido",
        page: "0",
        pageSize: "999",
      }),
    ).toEqual({
      clientId: undefined,
      status: "all",
      search: "",
      page: 1,
      pageSize: 10,
    });

    expect(
      listMattersSchema.safeParse({ search: "x".repeat(101) }).success,
    ).toBe(false);
  });
});
