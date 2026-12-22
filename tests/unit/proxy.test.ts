import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { consumePublicPageRateLimit } = vi.hoisted(() => ({
  consumePublicPageRateLimit: vi.fn(),
}));

vi.mock("@/server/services/public-links", () => ({
  consumePublicPageRateLimit,
}));

import { config, proxy } from "@/proxy";

describe("proxy", () => {
  beforeEach(() => {
    consumePublicPageRateLimit.mockReset();
    consumePublicPageRateLimit.mockResolvedValue({
      allowed: true,
      limit: 30,
      remaining: 29,
      retryAfterSeconds: 0,
    });
  });

  it("redireciona rota privada para o login sem cookie de sessão", async () => {
    const response = await proxy(
      new NextRequest("http://localhost:3000/dashboard"),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login",
    );
  });

  it("protege o painel, o CRM e a rota pública no matcher", () => {
    expect(config.matcher).toContain("/c/:path*");
    expect(config.matcher).toContain("/dashboard/:path*");
    expect(config.matcher).toContain("/clientes/:path*");
    expect(config.matcher).toContain("/atendimentos/:path*");
    expect(config.matcher).toContain("/formularios/:path*");
    expect(config.matcher).toContain("/auditoria/:path*");
  });

  it("deixa passar rota privada quando o cookie de sessão existe", async () => {
    const request = new NextRequest("http://localhost:3000/dashboard", {
      headers: {
        cookie: "better-auth.session_token=token-de-sessao",
      },
    });

    const response = await proxy(request);

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("aplica rate limit e cabeçalhos de segurança na leitura pública", async () => {
    const request = new NextRequest("http://localhost:3000/c/token-exemplo", {
      headers: {
        "x-forwarded-for": "203.0.113.10",
      },
    });

    const response = await proxy(request);

    expect(consumePublicPageRateLimit).toHaveBeenCalledWith("203.0.113.10");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const csp = response.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toMatch(/script-src[^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(response.headers.get("x-middleware-request-x-nonce")).not.toBeNull();
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toContain("'nonce-");
  });

  it("retorna 429 genérico com Retry-After e cabeçalhos quando bloqueado", async () => {
    consumePublicPageRateLimit.mockResolvedValue({
      allowed: false,
      limit: 30,
      remaining: 0,
      retryAfterSeconds: 42,
    });

    const response = await proxy(
      new NextRequest("http://localhost:3000/c/token-exemplo", {
        headers: { "x-forwarded-for": "203.0.113.11" },
      }),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("42");
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.text();
    expect(body).not.toContain("token-exemplo");
    expect(body).not.toContain("203.0.113.11");
  });

  it("não consome rate limit de página em POST (Server Actions)", async () => {
    const response = await proxy(
      new NextRequest("http://localhost:3000/c/token-exemplo", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.12" },
      }),
    );

    expect(consumePublicPageRateLimit).not.toHaveBeenCalled();
    expect(response.headers.get("Content-Security-Policy")).toContain(
      "frame-ancestors 'none'",
    );
  });
});
