import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FileNotFoundError,
  FileUnavailableError,
  ForbiddenError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  withSession: vi.fn(),
  getFileDownloadUrl: vi.fn(),
}));

vi.mock("@/lib/access", () => ({ withSession: mocks.withSession }));
vi.mock("@/server/services/responses", () => ({
  getFileDownloadUrl: mocks.getFileDownloadUrl,
}));

import { GET } from "@/app/api/arquivos/[fileId]/route";

const fetchMock = vi.fn();

function requestFor(fileId: string, org?: string) {
  const url = new URL(`https://app.exemplo.com/api/arquivos/${fileId}`);
  if (org) {
    url.searchParams.set("org", org);
  }

  return {
    nextUrl: url,
  } as Parameters<typeof GET>[0];
}

function contextFor(fileId: string) {
  return { params: Promise.resolve({ fileId }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  mocks.withSession.mockImplementation(async (handler: () => unknown) =>
    handler(),
  );
  mocks.getFileDownloadUrl.mockResolvedValue({
    fileId: "file-1",
    url: "https://storage.exemplo.com/objeto?assinatura=abc",
    expiresAt: new Date(Date.now() + 60_000),
    fileName: 'Relatório "final".pdf',
    mimeType: "application/pdf",
    scanStatus: "NAO_VERIFICADO",
  });
  fetchMock.mockResolvedValue(
    new Response("conteudo-do-arquivo", {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-length": "20",
      },
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/arquivos/[fileId] — download autenticado", () => {
  it("exige sessão/organização via withSession e encaminha a organização", async () => {
    const response = await GET(
      requestFor("file-1", "org-1"),
      contextFor("file-1"),
    );

    expect(response.status).toBe(200);
    expect(mocks.withSession).toHaveBeenCalledWith(expect.any(Function), {
      organizationId: "org-1",
    });
    expect(mocks.getFileDownloadUrl).toHaveBeenCalledWith({ fileId: "file-1" });
  });

  it("faz proxy da URL assinada e responde como attachment + nosniff + no-store", async () => {
    const response = await GET(
      requestFor("file-1", "org-1"),
      contextFor("file-1"),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://storage.exemplo.com/objeto?assinatura=abc",
      { method: "GET", cache: "no-store" },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-length")).toBe("20");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe(
      "private, no-store, max-age=0",
    );
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );
    const disposition = response.headers.get("content-disposition");
    expect(disposition).toContain("attachment;");
    expect(disposition).toContain("filename*=UTF-8''");
    expect(disposition).not.toContain("inline");
    expect(await response.text()).toBe("conteudo-do-arquivo");
  });

  it("mapeia erros de domínio para status seguros sem vazar detalhes", async () => {
    mocks.withSession.mockRejectedValueOnce(new ForbiddenError());
    const forbidden = await GET(requestFor("file-1"), contextFor("file-1"));
    expect(forbidden.status).toBe(403);
    expect(forbidden.headers.get("x-content-type-options")).toBe("nosniff");
    expect(forbidden.headers.get("cache-control")).toBe(
      "private, no-store, max-age=0",
    );
    expect(forbidden.headers.get("referrer-policy")).toBe("no-referrer");
    expect(forbidden.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(forbidden.headers.get("x-frame-options")).toBe("DENY");
    expect(forbidden.headers.get("content-security-policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );

    mocks.withSession.mockImplementationOnce(async (handler: () => unknown) =>
      handler(),
    );
    mocks.getFileDownloadUrl.mockRejectedValueOnce(new FileNotFoundError());
    const missing = await GET(requestFor("file-1"), contextFor("file-1"));
    expect(missing.status).toBe(404);

    mocks.withSession.mockImplementationOnce(async (handler: () => unknown) =>
      handler(),
    );
    mocks.getFileDownloadUrl.mockRejectedValueOnce(new FileUnavailableError());
    const unavailable = await GET(requestFor("file-1"), contextFor("file-1"));
    expect(unavailable.status).toBe(503);
  });

  it("retorna 404 quando o storage não entrega o objeto e 500 genérico em falha inesperada", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("nao encontrado", { status: 404 }),
    );
    const notFound = await GET(requestFor("file-1"), contextFor("file-1"));
    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("x-content-type-options")).toBe("nosniff");
    expect(notFound.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(notFound.headers.get("content-disposition")).toBeNull();
    expect(await notFound.text()).toBe("Arquivo indisponível para download.");

    mocks.getFileDownloadUrl.mockRejectedValueOnce(
      new Error("detalhe interno sigiloso"),
    );
    const failed = await GET(requestFor("file-1"), contextFor("file-1"));
    expect(failed.status).toBe(500);
    const body = await failed.text();
    expect(body).toBe("Não foi possível baixar o arquivo.");
    expect(body).not.toContain("sigiloso");
  });

  it("repropaga redirects do Next sem converter em erro genérico", async () => {
    const redirect = { digest: "NEXT_REDIRECT;replace;/login;307;" };
    mocks.withSession.mockRejectedValueOnce(redirect);

    await expect(GET(requestFor("file-1"), contextFor("file-1"))).rejects.toBe(
      redirect,
    );
  });
});
