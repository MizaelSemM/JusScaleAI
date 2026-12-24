import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UPLOAD_MAX_FILE_SIZE_BYTES } from "@/lib/storage/types";

type RouteModule = typeof import("@/app/api/e2e-storage/[...path]/route");
type E2eStorageModule = typeof import("@/lib/storage/e2e-local");

let tempDir = "";
let route: RouteModule;
let e2eStorage: E2eStorageModule;

async function setup(overrides: Record<string, string> = {}): Promise<void> {
  tempDir = await mkdtemp(path.join(os.tmpdir(), "jusscale-e2e-route-"));
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("E2E_FILE_STORAGE", "1");
  vi.stubEnv("E2E_FILE_STORAGE_DIR", tempDir);
  vi.stubEnv("VERCEL_ENV", "development");
  vi.stubEnv("RATE_LIMIT_SALT", "");
  for (const [key, value] of Object.entries(overrides)) {
    vi.stubEnv(key, value);
  }

  route = await import("@/app/api/e2e-storage/[...path]/route");
  e2eStorage = await import("@/lib/storage/e2e-local");
}

async function signedUrl(
  method: "PUT" | "GET",
  storageKey: string,
  contentType = "application/pdf",
  fileName = "arquivo-e2e.pdf",
): Promise<{ url: string; headers: Record<string, string> }> {
  const storage = new e2eStorage.E2eLocalFileStorage({
    dir: tempDir,
    baseUrl: "http://localhost:3000",
  });

  if (method === "PUT") {
    const target = await storage.createUploadTarget({
      storageKey,
      contentType,
      expiresInSeconds: 120,
    });
    return { url: target.url, headers: target.headers };
  }

  const download = await storage.getDownloadUrl({
    storageKey,
    expiresInSeconds: 120,
    fileName,
  });
  return { url: download.url, headers: {} };
}

function contextFor(pathSegments: string[]) {
  return { params: Promise.resolve({ path: pathSegments }) };
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = "";
  }
});

describe("rota /api/e2e-storage (somente E2E local)", () => {
  it("faz PUT, GET e HEAD com URL assinada e persiste content-type", async () => {
    await setup();
    const bytes = new TextEncoder().encode("%PDF-1.7\narquivo-e2e");
    const put = await signedUrl("PUT", "org-1/file-1");

    const putResponse = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from(bytes),
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(putResponse.status).toBe(200);

    const get = await signedUrl(
      "GET",
      "org-1/file-1",
      "application/pdf",
      'Relatório "final".pdf',
    );
    const getResponse = await route.GET(
      new NextRequest(get.url, { method: "GET" }),
      contextFor(["org-1", "file-1"]),
    );
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get("Content-Type")).toBe("application/pdf");
    expect(getResponse.headers.get("Cache-Control")).toBe(
      "private, no-store, max-age=0",
    );
    expect(getResponse.headers.get("Content-Disposition")).toContain(
      "attachment;",
    );
    expect(getResponse.headers.get("Content-Disposition")).toContain(
      "filename*=UTF-8''",
    );
    expect(getResponse.headers.get("Content-Disposition")).not.toContain(
      "inline",
    );
    expect(getResponse.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(getResponse.headers.get("X-Frame-Options")).toBe("DENY");
    expect(getResponse.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(getResponse.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(getResponse.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );
    expect(new Uint8Array(await getResponse.arrayBuffer())).toEqual(bytes);

    const headResponse = await route.HEAD(
      new NextRequest(get.url, { method: "HEAD" }),
      contextFor(["org-1", "file-1"]),
    );
    expect(headResponse.status).toBe(200);
    expect(headResponse.headers.get("Content-Length")).toBe(
      String(bytes.byteLength),
    );
    expect(headResponse.headers.get("Content-Type")).toBe("application/pdf");
    expect(headResponse.headers.get("Content-Disposition")).toContain(
      "attachment;",
    );
    expect(headResponse.headers.get("Cache-Control")).toBe(
      "private, no-store, max-age=0",
    );
    expect(headResponse.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await headResponse.arrayBuffer()).toHaveProperty("byteLength", 0);

    // Disposição adulterada na URL assinada é rejeitada com 404 genérico.
    const tamperedDisposition = new URL(get.url);
    tamperedDisposition.searchParams.set(
      "disposition",
      'inline; filename="malicioso.html"',
    );
    const tamperedGet = await route.GET(
      new NextRequest(tamperedDisposition, { method: "GET" }),
      contextFor(["org-1", "file-1"]),
    );
    expect(tamperedGet.status).toBe(404);
    expect(tamperedGet.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(tamperedGet.headers.get("Content-Security-Policy")).toContain(
      "sandbox",
    );
  });

  it("rejeita método, chave, assinatura e expiração inválidos com 404 genérico", async () => {
    await setup();
    const put = await signedUrl("PUT", "org-1/file-1");

    // Token emitido para PUT não autoriza GET.
    const wrongMethod = await route.GET(
      new NextRequest(put.url, { method: "GET" }),
      contextFor(["org-1", "file-1"]),
    );
    expect(wrongMethod.status).toBe(404);

    // Chave diferente da assinada.
    const wrongKey = await route.GET(
      new NextRequest(put.url, { method: "GET" }),
      contextFor(["org-1", "file-2"]),
    );
    expect(wrongKey.status).toBe(404);

    // Assinatura adulterada.
    const tampered = new URL(put.url);
    tampered.searchParams.set("sig", "0".repeat(64));
    const tamperedResponse = await route.PUT(
      new NextRequest(tampered, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(tamperedResponse.status).toBe(404);

    // Expiração no passado (mesmo com assinatura válida para outro exp).
    const expired = new URL(put.url);
    expired.searchParams.set("exp", "1");
    const expiredResponse = await route.PUT(
      new NextRequest(expired, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(expiredResponse.status).toBe(404);

    // Path traversal, segmento extra e percent-encoding inválido.
    const traversal = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["..", "file-1"]),
    );
    expect(traversal.status).toBe(404);

    const extraSegment = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["org-1", "file-1", "extra"]),
    );
    expect(extraSegment.status).toBe(404);

    const invalidEncoding = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["org-1", "%E0%A4%A"]),
    );
    expect(invalidEncoding.status).toBe(404);
  });

  it("rejeita payload vazio ou acima do limite", async () => {
    await setup();
    const put = await signedUrl("PUT", "org-1/file-1");

    const empty = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.alloc(0),
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(empty.status).toBe(400);

    const oversized = Buffer.alloc(UPLOAD_MAX_FILE_SIZE_BYTES + 1, 0x61);
    const tooLarge = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: {
          ...put.headers,
          "content-length": String(oversized.byteLength),
        },
        body: oversized,
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(tooLarge.status).toBe(413);
  });

  it("responde 404 quando o storage E2E não está habilitado", async () => {
    await setup({ E2E_FILE_STORAGE: "" });
    const put = await signedUrl("PUT", "org-1/file-1");

    const response = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(response.status).toBe(404);
  });

  it("nunca é habilitado em NODE_ENV=test", async () => {
    await setup({ NODE_ENV: "test" });
    const put = await signedUrl("PUT", "org-1/file-1");

    const response = await route.PUT(
      new NextRequest(put.url, {
        method: "PUT",
        headers: put.headers,
        body: Buffer.from("x"),
      }),
      contextFor(["org-1", "file-1"]),
    );
    expect(response.status).toBe(404);
  });
});
