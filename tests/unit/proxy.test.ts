import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

describe("proxy", () => {
  it("redireciona rota privada para o login sem cookie de sessão", () => {
    const response = proxy(new NextRequest("http://localhost:3000/dashboard"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login",
    );
  });

  it("protege o painel e o CRM de clientes no matcher", () => {
    expect(config.matcher).toContain("/dashboard/:path*");
    expect(config.matcher).toContain("/clientes/:path*");
    expect(config.matcher).toContain("/atendimentos/:path*");
    expect(config.matcher).toContain("/formularios/:path*");
    expect(config.matcher).toContain("/auditoria/:path*");
  });

  it("deixa passar rota privada quando o cookie de sessão existe", () => {
    const request = new NextRequest("http://localhost:3000/dashboard", {
      headers: {
        cookie: "better-auth.session_token=token-de-sessao",
      },
    });

    const response = proxy(request);

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
