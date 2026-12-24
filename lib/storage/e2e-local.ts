import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { buildContentDisposition } from "@/lib/storage/file-policy";
import {
  DOWNLOAD_URL_MAX_TTL_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
  type CreateUploadTargetInput,
  type DownloadUrl,
  type FileStorage,
  type GetDownloadUrlInput,
  type StoredObjectInfo,
  type UploadTarget,
} from "@/lib/storage/types";

const KEY_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/;
const MAX_KEY_SEGMENTS = 2;

function isValidStorageKey(storageKey: string): boolean {
  const segments = storageKey.split("/");
  if (segments.length !== MAX_KEY_SEGMENTS) {
    return false;
  }

  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      KEY_SEGMENT_PATTERN.test(segment),
  );
}

function resolveObjectPath(rootDir: string, storageKey: string): string | null {
  if (!isValidStorageKey(storageKey)) {
    return null;
  }

  const root = path.resolve(rootDir);
  const target = path.resolve(root, ...storageKey.split("/"));

  if (!target.startsWith(`${root}${path.sep}`)) {
    return null;
  }

  return target;
}

function signE2eStorageToken(input: {
  method: string;
  storageKey: string;
  expiresAtSeconds: number;
  disposition: string;
  secret: string;
}): string {
  return createHmac("sha256", input.secret)
    .update(
      `${input.method}:${input.storageKey}:${input.expiresAtSeconds}:${input.disposition}`,
    )
    .digest("hex");
}

function isValidSignedDisposition(disposition: string): boolean {
  return (
    disposition.length > 0 &&
    disposition.length <= 512 &&
    disposition.startsWith("attachment;") &&
    !/[\r\n]/.test(disposition)
  );
}

/**
 * Valida assinatura/token de URL local de E2E. Usado apenas pela rota
 * /api/e2e-storage; nunca fica disponível em produção. O download assina
 * também o `Content-Disposition` para impedir que a query seja adulterada.
 */
export function verifyE2eStorageToken(input: {
  method: string;
  storageKey: string;
  expiresAtSeconds: number;
  disposition?: string | null;
  signature: string;
  now?: Date;
}): boolean {
  const disposition = input.disposition ?? "";

  if (
    !isValidStorageKey(input.storageKey) ||
    !Number.isFinite(input.expiresAtSeconds) ||
    !/^[0-9a-f]{64}$/i.test(input.signature) ||
    (disposition.length > 0 && !isValidSignedDisposition(disposition)) ||
    (input.method === "GET" && !isValidSignedDisposition(disposition)) ||
    (input.method === "PUT" && disposition.length > 0)
  ) {
    return false;
  }

  const nowSeconds = Math.floor((input.now ?? new Date()).getTime() / 1000);
  if (input.expiresAtSeconds < nowSeconds) {
    return false;
  }

  const expected = signE2eStorageToken({
    method: input.method,
    storageKey: input.storageKey,
    expiresAtSeconds: input.expiresAtSeconds,
    disposition,
    secret: env.BETTER_AUTH_SECRET,
  });
  const expectedBuffer = Buffer.from(expected, "hex");
  const providedBuffer = Buffer.from(input.signature.toLowerCase(), "hex");

  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

export function isE2eLocalStorageEnabled(): boolean {
  return (
    env.E2E_FILE_STORAGE === "1" &&
    env.VERCEL_ENV !== "production" &&
    Boolean(env.E2E_FILE_STORAGE_DIR)
  );
}

export function encodeE2eStorageKey(storageKey: string): string {
  return storageKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/**
 * Adapter em disco para E2E (Playwright/CI). Só é selecionado com
 * E2E_FILE_STORAGE=1 fora de produção e nunca em NODE_ENV=test (os testes de
 * integração usam MemoryFileStorage). URLs apontam para a rota local
 * /api/e2e-storage assinadas com HMAC e curta duração.
 */
export class E2eLocalFileStorage implements FileStorage {
  private readonly rootDir: string;
  private readonly baseUrl: string;

  constructor(input: { dir: string; baseUrl: string }) {
    this.rootDir = path.resolve(input.dir);
    this.baseUrl = input.baseUrl.replace(/\/+$/, "");
  }

  private buildSignedUrl(
    method: "PUT" | "GET",
    storageKey: string,
    expiresInSeconds: number,
    disposition = "",
  ): { url: string; expiresAt: Date } {
    const now = new Date();
    const expiresAtSeconds =
      Math.floor(now.getTime() / 1000) + expiresInSeconds;
    const signature = signE2eStorageToken({
      method,
      storageKey,
      expiresAtSeconds,
      disposition,
      secret: env.BETTER_AUTH_SECRET,
    });
    const encodedKey = encodeE2eStorageKey(storageKey);
    const query = new URLSearchParams();
    query.set("exp", String(expiresAtSeconds));
    if (disposition) {
      query.set("disposition", disposition);
    }
    query.set("sig", signature);

    return {
      url: `${this.baseUrl}/api/e2e-storage/${encodedKey}?${query.toString()}`,
      expiresAt: new Date(expiresAtSeconds * 1000),
    };
  }

  async createUploadTarget(
    input: CreateUploadTargetInput,
  ): Promise<UploadTarget> {
    const expiresInSeconds = Math.min(
      900,
      Math.max(1, input.expiresInSeconds ?? UPLOAD_URL_TTL_SECONDS),
    );
    const signed = this.buildSignedUrl(
      "PUT",
      input.storageKey,
      expiresInSeconds,
    );

    return {
      url: signed.url,
      method: "PUT",
      headers: { "Content-Type": input.contentType },
      expiresAt: signed.expiresAt,
    };
  }

  async head(storageKey: string): Promise<StoredObjectInfo | null> {
    const objectPath = resolveObjectPath(this.rootDir, storageKey);
    if (!objectPath) {
      return null;
    }

    try {
      const [info, contentType] = await Promise.all([
        stat(objectPath),
        readFile(`${objectPath}.content-type`, "utf8").catch(() => null),
      ]);

      return {
        sizeBytes: info.size,
        contentType: contentType?.trim() || null,
      };
    } catch {
      return null;
    }
  }

  async read(
    storageKey: string,
    options?: { maxBytes?: number },
  ): Promise<Uint8Array | null> {
    const objectPath = resolveObjectPath(this.rootDir, storageKey);
    if (!objectPath) {
      return null;
    }

    try {
      const bytes = await readFile(objectPath);
      const maxBytes = options?.maxBytes;
      const sliced =
        maxBytes === undefined
          ? bytes
          : bytes.subarray(0, Math.max(1, Math.floor(maxBytes)));
      return new Uint8Array(sliced);
    } catch {
      return null;
    }
  }

  async getDownloadUrl(input: GetDownloadUrlInput): Promise<DownloadUrl> {
    const expiresInSeconds = Math.min(
      DOWNLOAD_URL_MAX_TTL_SECONDS,
      Math.max(1, input.expiresInSeconds ?? DOWNLOAD_URL_MAX_TTL_SECONDS),
    );
    const signed = this.buildSignedUrl(
      "GET",
      input.storageKey,
      expiresInSeconds,
      buildContentDisposition(input.fileName ?? "arquivo"),
    );

    return {
      url: signed.url,
      method: "GET",
      expiresAt: signed.expiresAt,
    };
  }

  async delete(storageKey: string): Promise<void> {
    const objectPath = resolveObjectPath(this.rootDir, storageKey);
    if (!objectPath) {
      return;
    }

    await rm(objectPath, { force: true });
    await rm(`${objectPath}.content-type`, { force: true });
  }

  /** Usado pela rota local de E2E para persistir o PUT. */
  async writeObject(
    storageKey: string,
    bytes: Uint8Array,
    contentType: string | null,
  ): Promise<void> {
    const objectPath = resolveObjectPath(this.rootDir, storageKey);
    if (!objectPath) {
      throw new Error("Chave de storage inválida.");
    }

    await mkdir(path.dirname(objectPath), { recursive: true });
    await writeFile(objectPath, bytes);
    if (contentType) {
      await writeFile(`${objectPath}.content-type`, contentType, "utf8");
    }
  }
}

export { isValidStorageKey };
