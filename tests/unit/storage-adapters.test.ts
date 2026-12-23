import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryFileStorage } from "@/lib/storage/memory";
import {
  buildSignedRequestUrl,
  createStorageKey,
  generateFileId,
  S3FileStorage,
} from "@/lib/storage/s3";
import { scanFile } from "@/lib/storage/scan";
import { UPLOADED_FILE_SCAN_STATUS_VALUES } from "@/lib/storage/scan-status";
import {
  DOWNLOAD_URL_MAX_TTL_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/storage/types";

const config = {
  endpoint: "https://storage.exemplo.com/storage/v1/s3",
  region: "sa-east-1",
  bucket: "jusscale-private",
  accessKeyId: "AKIAEXEMPLO",
  secretAccessKey: "segredo-super-secreto",
};

describe("MemoryFileStorage (adapter de teste)", () => {
  it("cria alvo de upload pré-assinado e controla expiração", async () => {
    const storage = new MemoryFileStorage();
    const target = await storage.createUploadTarget({
      storageKey: "org-1/file-1",
      contentType: "application/pdf",
    });

    expect(target.method).toBe("PUT");
    expect(target.url).toContain("memory://upload/");
    expect(target.headers).toEqual({ "Content-Type": "application/pdf" });
    expect(target.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(target.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + UPLOAD_URL_TTL_SECONDS * 1000 + 1000,
    );

    const custom = await storage.createUploadTarget({
      storageKey: "org-1/file-1",
      contentType: "text/plain",
      expiresInSeconds: 30,
    });
    expect(custom.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 31_000);
  });

  it("armazena, consulta, lê com limite e remove objetos", async () => {
    const storage = new MemoryFileStorage();

    expect(await storage.head("org-1/file-1")).toBeNull();
    expect(await storage.read("org-1/file-1")).toBeNull();

    storage.putObject(
      "org-1/file-1",
      new Uint8Array([0x25, 0x50, 0x44, 0x46]),
      "application/pdf",
    );
    expect(await storage.head("org-1/file-1")).toEqual({
      sizeBytes: 4,
      contentType: "application/pdf",
    });

    const full = await storage.read("org-1/file-1");
    expect([...(full ?? [])]).toEqual([0x25, 0x50, 0x44, 0x46]);

    const prefix = await storage.read("org-1/file-1", { maxBytes: 2 });
    expect([...(prefix ?? [])]).toEqual([0x25, 0x50]);

    // Cópia defensiva: alterar o retorno não muda o objeto armazenado.
    if (full) {
      full[0] = 0x00;
    }
    expect((await storage.read("org-1/file-1"))?.[0]).toBe(0x25);

    expect(storage.getObject("org-1/file-1")?.contentType).toBe(
      "application/pdf",
    );

    await storage.delete("org-1/file-1");
    expect(await storage.head("org-1/file-1")).toBeNull();

    storage.putObject("org-2/file-2", "texto", "text/plain");
    storage.clear();
    expect(await storage.head("org-2/file-2")).toBeNull();
  });

  it("gera URL de download assinada com TTL máximo de 60s", async () => {
    const storage = new MemoryFileStorage();
    const url = await storage.getDownloadUrl({
      storageKey: "org-1/file-1",
      expiresInSeconds: 300,
      fileName: "Relatório.pdf",
    });

    expect(url.method).toBe("GET");
    expect(url.url).toContain("memory://download/");
    expect(url.url).toContain(`expires=${DOWNLOAD_URL_MAX_TTL_SECONDS}`);
    expect(url.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + DOWNLOAD_URL_MAX_TTL_SECONDS * 1000 + 1000,
    );
    expect(url.url).not.toContain("https://");

    const short = await storage.getDownloadUrl({
      storageKey: "org-1/file-1",
      expiresInSeconds: 5,
      fileName: "a.txt",
    });
    expect(short.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 6_000);
  });
});

describe("lib/storage/s3 — SigV4 nativo sem SDK", () => {
  it("reproduz vetor de teste SigV4 conhecido (canonical request 03e940...)", () => {
    const url = buildSignedRequestUrl({
      config: {
        endpoint: "https://s3.example.com",
        region: "us-east-1",
        bucket: "examplebucket",
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      },
      method: "GET",
      storageKey: "org-1/relatorio final.pdf",
      expiresInSeconds: 60,
      query: {
        "response-content-disposition": 'attachment; filename="relatorio.pdf"',
      },
      now: new Date("2026-12-21T12:00:00.000Z"),
    });

    // Vetor calculado de forma independente a partir da especificação AWS4
    // (canonical request SHA-256:
    // 03e940461cca7dae35ff907a892c5e63ac1d4e2bade3df69b667cb0d090c2e73).
    expect(url).toBe(
      "https://s3.example.com/examplebucket/org-1/relatorio%20final.pdf" +
        "?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
        "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20261221%2Fus-east-1%2Fs3%2Faws4_request" +
        "&X-Amz-Date=20261221T120000Z" +
        "&X-Amz-Expires=60" +
        "&X-Amz-SignedHeaders=host" +
        "&response-content-disposition=attachment%3B%20filename%3D%22relatorio.pdf%22" +
        "&X-Amz-Signature=ed8d7840164c860e76a602a05c18fce638c1561f4003bcdbccf6b26cb91fad39",
    );
  });

  it("gera URL assinada determinística e com escopo correto", () => {
    const fixedNow = new Date("2026-12-21T12:00:00.000Z");
    const input = {
      config,
      method: "PUT" as const,
      storageKey: "org-1/file-1",
      expiresInSeconds: 300,
      headers: { "Content-Type": "application/pdf" },
      now: fixedNow,
    };

    const first = buildSignedRequestUrl(input);
    const second = buildSignedRequestUrl(input);
    expect(first).toBe(second);

    const url = new URL(first);
    expect(url.origin).toBe("https://storage.exemplo.com");
    expect(url.pathname).toBe("/storage/v1/s3/jusscale-private/org-1/file-1");
    expect(url.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(url.searchParams.get("X-Amz-Credential")).toBe(
      "AKIAEXEMPLO/20261221/sa-east-1/s3/aws4_request",
    );
    expect(url.searchParams.get("X-Amz-Date")).toBe("20261221T120000Z");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-type;host",
    );
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toContain(config.secretAccessKey);
    expect(first).not.toContain("Contrato.pdf");

    const differentKey = buildSignedRequestUrl({
      ...input,
      storageKey: "org-1/file-2",
    });
    expect(differentKey).not.toBe(first);

    const withQuery = buildSignedRequestUrl({
      ...input,
      method: "GET",
      query: { "response-content-disposition": 'attachment; filename="a.pdf"' },
    });
    const queryUrl = new URL(withQuery);
    expect(queryUrl.searchParams.get("response-content-disposition")).toBe(
      'attachment; filename="a.pdf"',
    );
    const keys = [...queryUrl.searchParams.keys()];
    expect(keys.at(-1)).toBe("X-Amz-Signature");
    const signedQueryKeys = keys.slice(0, -1);
    expect(signedQueryKeys).toEqual([...signedQueryKeys].sort());
  });

  it("codifica storageKey por segmento preservando a barra", () => {
    const signed = buildSignedRequestUrl({
      config,
      method: "GET",
      storageKey: "org 1/pasta/arquivo especial.pdf",
      expiresInSeconds: 60,
      now: new Date("2026-12-21T12:00:00.000Z"),
    });
    const url = new URL(signed);
    expect(url.pathname).toContain(
      "/jusscale-private/org%201/pasta/arquivo%20especial.pdf",
    );
  });

  it("createUploadTarget assina Content-Type e limita expiração", async () => {
    const storage = new S3FileStorage(config);
    const target = await storage.createUploadTarget({
      storageKey: "org-1/file-1",
      contentType: "application/pdf",
      expiresInSeconds: 99999,
    });

    expect(target.method).toBe("PUT");
    expect(target.headers).toEqual({ "Content-Type": "application/pdf" });
    const url = new URL(target.url);
    expect(url.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-type;host",
    );
    expect(target.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("getDownloadUrl força attachment e TTL <= 60s", async () => {
    const storage = new S3FileStorage(config);
    const download = await storage.getDownloadUrl({
      storageKey: "org-1/file-1",
      expiresInSeconds: 9999,
      fileName: "Relatório.pdf",
    });

    const url = new URL(download.url);
    expect(url.searchParams.get("X-Amz-Expires")).toBe(
      String(DOWNLOAD_URL_MAX_TTL_SECONDS),
    );
    expect(url.searchParams.get("response-content-disposition")).toContain(
      "attachment; filename=",
    );
    expect(download.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + DOWNLOAD_URL_MAX_TTL_SECONDS * 1000 + 1000,
    );
  });
});

describe("S3FileStorage — operações via fetch", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("head retorna nulidade em 404, metadados em 200 e lança em falha", async () => {
    const storage = new S3FileStorage(config);

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await storage.head("org-1/file-1")).toBeNull();

    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 200,
        headers: {
          "content-length": "1234",
          "content-type": "application/pdf",
        },
      }),
    );
    expect(await storage.head("org-1/file-1")).toEqual({
      sizeBytes: 1234,
      contentType: "application/pdf",
    });

    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    expect(init.method).toBe("HEAD");
    expect(init.cache).toBe("no-store");
    expect(new URL(url).searchParams.get("X-Amz-Signature")).toMatch(
      /^[a-f0-9]{64}$/,
    );

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(storage.head("org-1/file-1")).rejects.toThrow(
      "Falha ao consultar objeto no storage.",
    );

    fetchMock.mockResolvedValueOnce(
      new Response(null, {
        status: 200,
        headers: { "content-type": "application/pdf" },
      }),
    );
    await expect(storage.head("org-1/file-1")).rejects.toThrow(
      "Tamanho de objeto inválido no storage.",
    );
  });

  it("read usa Range e retorna bytes ou null em 404", async () => {
    const storage = new S3FileStorage(config);

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await storage.read("org-1/file-1")).toBeNull();

    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), { status: 206 }),
    );
    const bytes = await storage.read("org-1/file-1", { maxBytes: 4 });
    expect([...(bytes ?? [])]).toEqual([0x25, 0x50, 0x44, 0x46]);

    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({ range: "bytes=0-3" });
    expect(new URL(url).searchParams.get("X-Amz-SignedHeaders")).toBe(
      "host;range",
    );

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(storage.read("org-1/file-1")).rejects.toThrow(
      "Falha ao ler objeto no storage.",
    );
  });

  it("delete aceita 204/404 e falha em erro do storage", async () => {
    const storage = new S3FileStorage(config);

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(storage.delete("org-1/file-1")).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(storage.delete("org-1/file-1")).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(storage.delete("org-1/file-1")).rejects.toThrow(
      "Falha ao remover objeto do storage.",
    );
  });
});

describe("chaves e hook de antivírus", () => {
  it("gera storageKey no servidor sem derivar do nome do arquivo", () => {
    const fileId = generateFileId();
    expect(fileId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(createStorageKey("org-1", fileId)).toBe(`org-1/${fileId}`);
    expect(createStorageKey("org-1", "file-1")).not.toContain("Documento.pdf");
  });

  it("scanFile padrão é no-op e mantém NAO_VERIFICADO", async () => {
    expect([...UPLOADED_FILE_SCAN_STATUS_VALUES]).toEqual([
      "NAO_VERIFICADO",
      "LIMPO",
      "INFECTADO",
    ]);
    await expect(
      scanFile({
        storageKey: "org-1/file-1",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).resolves.toBe("NAO_VERIFICADO");
  });
});
