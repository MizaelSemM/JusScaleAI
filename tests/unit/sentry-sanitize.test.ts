import { describe, expect, it } from "vitest";
import { sanitizeEvent } from "@/lib/sentry";

type TestEvent = {
  message?: string;
  level?: string;
  user?: { id?: string; email?: string; ip?: string };
  request?: {
    method?: string;
    url?: string;
    data?: unknown;
    query_string?: string;
    cookies?: Record<string, string>;
    headers: Record<string, string>;
  };
  contexts?: unknown;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  breadcrumbs?: Array<{
    type?: string;
    category?: string;
    data?: unknown;
    message?: string;
  }>;
};

function baseEvent(): TestEvent {
  return {
    message: "Erro ao processar atendimento",
    level: "error",
    user: { id: "123", email: "usuario@exemplo.com", ip: "1.2.3.4" },
    request: {
      method: "POST",
      url: "https://app.jusscale.ai/atendimentos?token=abc123&senha=xyz",
      data: { cpf: "123.456.789-00", conteudo: "segredo" },
      query_string: "token=abc123&senha=xyz",
      cookies: { sessionid: "sess-secreto" },
      headers: {
        cookie: "sessionid=sess-secreto",
        authorization: "Bearer token-secreto",
        "content-type": "application/json",
      },
    },
    contexts: { trace: { trace_id: "123" } },
    tags: { tag: "valor" },
    extra: { campo: "sensível" },
    breadcrumbs: [
      {
        type: "http",
        category: "http",
        data: {
          url: "https://api.externo.com/dados?token=abc",
          body: { cpf: "111" },
        },
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /dashboard",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /clientes",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /atendimentos",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /config",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /sair",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /a",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /b",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /c",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /d",
      },
      {
        type: "navigation",
        category: "navigation",
        message: "navegou para /e",
      },
    ],
  };
}

describe("lib/sentry sanitizeEvent (PII)", () => {
  it("remove dados do usuário (user)", () => {
    const event = sanitizeEvent(
      baseEvent() as Parameters<typeof sanitizeEvent>[0],
    );
    expect(event.user).toBeUndefined();
  });

  it("remove corpo da requisição (request.data)", () => {
    const event = sanitizeEvent(
      baseEvent() as Parameters<typeof sanitizeEvent>[0],
    );
    expect(event.request?.data).toBeUndefined();
  });

  it("remove query string da URL e do request.query_string", () => {
    const event = sanitizeEvent(
      baseEvent() as Parameters<typeof sanitizeEvent>[0],
    );
    expect(event.request?.query_string).toBeUndefined();
    expect(event.request?.url).not.toContain("?");
    expect(event.request?.url).not.toContain("token");
    expect(event.request?.url).not.toContain("senha");
  });

  it("remove cookies da requisição", () => {
    const event = sanitizeEvent(
      baseEvent() as Parameters<typeof sanitizeEvent>[0],
    );
    expect(event.request?.cookies).toBeUndefined();
  });

  it("redige cabeçalhos sensíveis (cookie, authorization, IP e referer)", () => {
    const event = sanitizeEvent({
      ...baseEvent(),
      request: {
        method: "GET",
        url: "https://app.jusscale.ai/c/token123",
        headers: {
          cookie: "sessionid=sess-secreto",
          authorization: "Bearer token-secreto",
          "x-forwarded-for": "203.0.113.10",
          "x-real-ip": "203.0.113.10",
          "x-vercel-forwarded-for": "203.0.113.10",
          referer: "https://app.jusscale.ai/c/token123",
          "user-agent": "navegador do cliente",
          "content-type": "application/json",
        },
      },
    } as unknown as Parameters<typeof sanitizeEvent>[0]);
    const headers = event.request?.headers as Record<string, string>;
    expect(headers.cookie).toBe("[Redacted]");
    expect(headers.authorization).toBe("[Redacted]");
    expect(headers["x-forwarded-for"]).toBe("[Redacted]");
    expect(headers["x-real-ip"]).toBe("[Redacted]");
    expect(headers["x-vercel-forwarded-for"]).toBe("[Redacted]");
    expect(headers.referer).toBe("[Redacted]");
    expect(headers["user-agent"]).toBe("[Redacted]");
    expect(headers["content-type"]).toBe("application/json");
    expect(JSON.stringify(event)).not.toContain("203.0.113.10");
    expect(JSON.stringify(event)).not.toContain("token123");
  });

  it("remove contexts, tags e extra", () => {
    const event = sanitizeEvent(
      baseEvent() as Parameters<typeof sanitizeEvent>[0],
    );
    expect(event.contexts).toBeUndefined();
    expect(event.tags).toBeUndefined();
    expect(event.extra).toBeUndefined();
  });

  it("remove data dos breadcrumbs e limita a 10", () => {
    const event = sanitizeEvent(
      baseEvent() as Parameters<typeof sanitizeEvent>[0],
    );
    expect(event.breadcrumbs).toHaveLength(10);
    for (const breadcrumb of event.breadcrumbs ?? []) {
      expect(breadcrumb.data).toBeUndefined();
    }
  });

  it("retorna evento (não null) quando não há PII", () => {
    const event = sanitizeEvent({
      message: "erro genérico",
      level: "error",
    } as Parameters<typeof sanitizeEvent>[0]);
    expect(event).not.toBeNull();
    expect(event.message).toBe("erro genérico");
  });

  it("remove o token de coleta de URL, transação e breadcrumbs", () => {
    const token = "abc123DEF456_ghi789-jkl012MNO345pqr678";
    const event = sanitizeEvent({
      message: "erro na rota pública",
      level: "error",
      transaction: `GET /c/${token}`,
      request: {
        method: "GET",
        url: `https://app.jusscale.ai/c/${token}?foo=bar`,
        headers: {},
      },
      breadcrumbs: [
        {
          type: "navigation",
          category: "navigation",
          message: `navegou para /c/${token}`,
        },
        {
          type: "http",
          category: "http",
          data: { url: `https://app.jusscale.ai/c/${token}` },
        },
      ],
    } as unknown as Parameters<typeof sanitizeEvent>[0]);

    const serialized = JSON.stringify(event);
    expect(serialized).not.toContain(token);
    expect(event.transaction).toBe("GET /c/[token]");
    expect(event.request?.url).toContain("/c/[token]");
    expect(event.request?.url).not.toContain("?foo=bar");
    expect(event.breadcrumbs?.[0]?.message).toBe("navegou para /c/[token]");
    expect(event.breadcrumbs?.[1]?.data).toBeUndefined();
  });

  it("não envia respostas, nomes de arquivo e token mesmo em payload realista", () => {
    const token = "TOKEN_REAL_DO_LINK_1234567890abcdefghij";
    const answer = "Resposta sigilosa do cliente com CPF 529.982.247-25";
    const fileName = "documento-confidencial-do-cliente.pdf";

    const event = sanitizeEvent({
      message: `falha ao processar /c/${token}`,
      level: "error",
      transaction: `POST /c/${token}`,
      request: {
        method: "POST",
        url: `https://app.jusscale.ai/c/${token}?resposta=${encodeURIComponent(answer)}`,
        data: { answers: { nome: answer }, fileName },
        query_string: `resposta=${encodeURIComponent(answer)}`,
        cookies: { session: "sessao-secreta" },
        headers: {
          cookie: "session=sessao-secreta",
          "x-file-name": fileName,
          "content-type": "application/json",
        },
      },
      extra: { answers: { nome: answer }, fileName },
      contexts: { resposta: { valor: answer }, arquivo: { nome: fileName } },
      tags: { arquivo: fileName, resposta: answer },
      logentry: { message: `erro em /c/${token}` },
      exception: {
        values: [
          {
            value: `Error ao ler /c/${token}`,
            stacktrace: {
              frames: [{ vars: { answer, fileName } }],
            },
          },
        ],
      },
      breadcrumbs: [
        {
          type: "http",
          category: "http",
          message: `POST /c/${token}`,
          data: { url: `https://app.jusscale.ai/c/${token}`, answer, fileName },
        },
      ],
    } as unknown as Parameters<typeof sanitizeEvent>[0]);

    const serialized = JSON.stringify(event);
    expect(serialized).not.toContain(token);
    expect(serialized).not.toContain(answer);
    expect(serialized).not.toContain(fileName);
    expect(serialized).not.toContain("529.982.247-25");
    expect(serialized).not.toContain("sessao-secreta");
    expect(serialized).not.toContain("?resposta=");

    expect(event.message).toBe("falha ao processar /c/[token]");
    expect(
      (event as { logentry?: { message?: string } }).logentry?.message,
    ).toBe("erro em /c/[token]");
    expect(
      (
        event as {
          exception?: { values?: Array<{ value?: string }> };
        }
      ).exception?.values?.[0]?.value,
    ).toBe("Error ao ler /c/[token]");
    expect(event.request?.data).toBeUndefined();
    expect(event.request?.query_string).toBeUndefined();
    expect(event.request?.cookies).toBeUndefined();
    expect(event.extra).toBeUndefined();
    expect(event.contexts).toBeUndefined();
    expect(event.tags).toBeUndefined();
    expect(event.breadcrumbs?.[0]?.data).toBeUndefined();
  });

  it("beforeBreadcrumb remove o token inclusive sem sanitizeEvent", async () => {
    const { beforeBreadcrumb } = await import("@/lib/sentry");
    const token = "TOKEN_SUPER_SECRETO_123456";
    const breadcrumb = beforeBreadcrumb({
      type: "navigation",
      category: "navigation",
      message: `/c/${token}`,
    });

    expect(breadcrumb?.message).toBe("/c/[token]");
    expect(JSON.stringify(breadcrumb)).not.toContain(token);
  });

  it("beforeBreadcrumb remove dados de requisição HTTP (URL com token/query e corpo)", async () => {
    const { beforeBreadcrumb } = await import("@/lib/sentry");
    const token = "TOKEN_BREADCRUMB_SECRETO";
    const breadcrumb = beforeBreadcrumb({
      type: "http",
      category: "http",
      message: `POST /c/${token}`,
      data: {
        url: `https://app.jusscale.ai/c/${token}?cpf=123`,
        body: { cpf: "529.982.247-25" },
        headers: { cookie: "session=secreta" },
      },
    });

    expect(breadcrumb?.message).toBe("POST /c/[token]");
    expect(breadcrumb?.data).toBeUndefined();
    expect(JSON.stringify(breadcrumb)).not.toContain(token);
    expect(JSON.stringify(breadcrumb)).not.toContain("529.982.247-25");
  });
});
