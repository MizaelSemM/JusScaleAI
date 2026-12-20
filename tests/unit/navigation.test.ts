import { describe, expect, it } from "vitest";
import { buildPath } from "@/lib/navigation";

describe("lib/navigation", () => {
  it("monta a URL apenas com parâmetros preenchidos", () => {
    expect(
      buildPath("/clientes", {
        org: "org-1",
        q: "",
        status: undefined,
        page: 2,
      }),
    ).toBe("/clientes?org=org-1&page=2");
  });

  it("retorna o caminho sem query quando não há parâmetros", () => {
    expect(buildPath("/clientes")).toBe("/clientes");
    expect(buildPath("/clientes", { q: "", status: null })).toBe("/clientes");
  });

  it("codifica os valores dos parâmetros", () => {
    expect(buildPath("/clientes", { q: "João & Cia", org: "org 1" })).toBe(
      "/clientes?q=Jo%C3%A3o+%26+Cia&org=org+1",
    );
  });
});
