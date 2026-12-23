import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  E2eLocalFileStorage,
  encodeE2eStorageKey,
  isE2eLocalStorageEnabled,
  isValidStorageKey,
  verifyE2eStorageToken,
} from "@/lib/storage/e2e-local";

const tempDirs: string[] = [];

async function freshDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "jusscale-e2e-storage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("lib/storage/e2e-local", () => {
  it("fica desabilitado por padrão (sem E2E_FILE_STORAGE=1)", () => {
    expect(isE2eLocalStorageEnabled()).toBe(false);
  });

  it("valida chaves de storage sem permitir traversal ou caminhos extras", () => {
    expect(isValidStorageKey("org-1/file-1")).toBe(true);
    expect(isValidStorageKey("org_1/arquivo.pdf.v2")).toBe(true);

    for (const invalid of [
      "",
      "org-1",
      "org-1/file-1/extra",
      "../file",
      "org-1/..",
      "org-1/",
      "/etc/passwd",
      "org-1/file 1",
      "org-1\\file",
    ]) {
      expect(isValidStorageKey(invalid)).toBe(false);
    }
  });

  it("codifica cada segmento da chave preservando a barra", () => {
    expect(encodeE2eStorageKey("org-1/file-1")).toBe("org-1/file-1");
    expect(encodeE2eStorageKey("org 1/arquivo#1.pdf")).toBe(
      "org%201/arquivo%231.pdf",
    );
  });

  it("gera URL PUT assinada e permite validar o token", async () => {
    const dir = await freshDir();
    const storage = new E2eLocalFileStorage({
      dir,
      baseUrl: "http://localhost:3000/",
    });
    const target = await storage.createUploadTarget({
      storageKey: "org-1/file-1",
      contentType: "application/pdf",
      expiresInSeconds: 120,
    });

    expect(target.method).toBe("PUT");
    expect(target.headers).toEqual({ "Content-Type": "application/pdf" });
    expect(target.url).toMatch(
      /^http:\/\/localhost:3000\/api\/e2e-storage\/org-1\/file-1\?exp=\d+&sig=[0-9a-f]{64}$/,
    );

    const url = new URL(target.url);
    const exp = Number(url.searchParams.get("exp"));
    const sig = url.searchParams.get("sig") ?? "";

    expect(
      verifyE2eStorageToken({
        method: "PUT",
        storageKey: "org-1/file-1",
        expiresAtSeconds: exp,
        signature: sig,
      }),
    ).toBe(true);

    // Método, chave, assinatura e expiração são vinculados ao token.
    expect(
      verifyE2eStorageToken({
        method: "GET",
        storageKey: "org-1/file-1",
        expiresAtSeconds: exp,
        signature: sig,
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "PUT",
        storageKey: "org-1/file-2",
        expiresAtSeconds: exp,
        signature: sig,
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "PUT",
        storageKey: "org-1/file-1",
        expiresAtSeconds: exp,
        signature: "0".repeat(64),
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "PUT",
        storageKey: "org-1/file-1",
        expiresAtSeconds: exp,
        signature: "assinatura-invalida",
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "PUT",
        storageKey: "org-1/file-1",
        expiresAtSeconds: exp,
        signature: sig,
        now: new Date((exp + 1) * 1000),
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "PUT",
        storageKey: "../file",
        expiresAtSeconds: exp,
        signature: sig,
      }),
    ).toBe(false);
  });

  it("escreve, consulta, lê com limite, gera download e remove objetos", async () => {
    const dir = await freshDir();
    const storage = new E2eLocalFileStorage({
      dir,
      baseUrl: "http://localhost:3000",
    });
    const bytes = new TextEncoder().encode("%PDF-1.4\nconteúdo");

    await storage.writeObject("org-1/file-1", bytes, "application/pdf");

    expect(await storage.head("org-1/file-1")).toEqual({
      sizeBytes: bytes.byteLength,
      contentType: "application/pdf",
    });
    expect(await storage.read("org-1/file-1")).toEqual(bytes);
    expect(
      Array.from((await storage.read("org-1/file-1", { maxBytes: 4 })) ?? []),
    ).toEqual([0x25, 0x50, 0x44, 0x46]);

    const download = await storage.getDownloadUrl({
      storageKey: "org-1/file-1",
      expiresInSeconds: 999,
      fileName: 'Relatório "final".pdf',
    });
    expect(download.method).toBe("GET");
    expect(download.url).toContain("/api/e2e-storage/org-1/file-1?exp=");
    expect(download.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 61_000,
    );

    const downloadUrl = new URL(download.url);
    const downloadExp = Number(downloadUrl.searchParams.get("exp"));
    const downloadSig = downloadUrl.searchParams.get("sig") ?? "";
    const disposition = downloadUrl.searchParams.get("disposition") ?? "";
    expect(disposition).toContain("attachment;");
    expect(disposition).toContain("filename*=UTF-8''");
    expect(disposition).not.toContain("inline");

    expect(
      verifyE2eStorageToken({
        method: "GET",
        storageKey: "org-1/file-1",
        expiresAtSeconds: downloadExp,
        disposition,
        signature: downloadSig,
      }),
    ).toBe(true);

    // Disposição adulterada ou ausente invalida a assinatura do download.
    expect(
      verifyE2eStorageToken({
        method: "GET",
        storageKey: "org-1/file-1",
        expiresAtSeconds: downloadExp,
        disposition: "inline",
        signature: downloadSig,
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "GET",
        storageKey: "org-1/file-1",
        expiresAtSeconds: downloadExp,
        signature: downloadSig,
      }),
    ).toBe(false);
    expect(
      verifyE2eStorageToken({
        method: "GET",
        storageKey: "org-1/file-1",
        expiresAtSeconds: downloadExp,
        disposition,
        signature: "0".repeat(64),
      }),
    ).toBe(false);

    await storage.delete("org-1/file-1");
    expect(await storage.head("org-1/file-1")).toBeNull();
    expect(await storage.read("org-1/file-1")).toBeNull();
  });

  it("ignora chaves inválidas em head/read/delete/writeObject", async () => {
    const dir = await freshDir();
    const storage = new E2eLocalFileStorage({
      dir,
      baseUrl: "http://localhost:3000",
    });

    expect(await storage.head("../fora")).toBeNull();
    expect(await storage.read("org-1/../../fora")).toBeNull();
    await expect(storage.delete("../fora")).resolves.toBeUndefined();
    await expect(
      storage.writeObject("../fora", new Uint8Array([1]), "text/plain"),
    ).rejects.toThrow("Chave de storage inválida.");
  });
});
