import { randomUUID } from "node:crypto";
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

type StoredObject = {
  bytes: Uint8Array;
  contentType: string;
};

/**
 * Adapter em memória usado SOMENTE em testes/desenvolvimento local. Mantém
 * os objetos no processo e não é utilizado em produção.
 */
export class MemoryFileStorage implements FileStorage {
  private readonly objects = new Map<string, StoredObject>();

  async createUploadTarget(
    input: CreateUploadTargetInput,
  ): Promise<UploadTarget> {
    const expiresInSeconds = input.expiresInSeconds ?? UPLOAD_URL_TTL_SECONDS;
    const token = randomUUID();

    return {
      url: `memory://upload/${encodeURIComponent(input.storageKey)}?token=${token}`,
      method: "PUT",
      headers: { "Content-Type": input.contentType },
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
    };
  }

  async head(storageKey: string): Promise<StoredObjectInfo | null> {
    const stored = this.objects.get(storageKey);

    if (!stored) {
      return null;
    }

    return {
      sizeBytes: stored.bytes.byteLength,
      contentType: stored.contentType,
    };
  }

  async read(
    storageKey: string,
    options?: { maxBytes?: number },
  ): Promise<Uint8Array | null> {
    const stored = this.objects.get(storageKey);

    if (!stored) {
      return null;
    }

    const maxBytes = options?.maxBytes;
    return maxBytes === undefined
      ? stored.bytes.slice()
      : stored.bytes.slice(0, Math.max(1, Math.floor(maxBytes)));
  }

  async getDownloadUrl(input: GetDownloadUrlInput): Promise<DownloadUrl> {
    const expiresInSeconds = Math.min(
      Math.max(1, input.expiresInSeconds ?? DOWNLOAD_URL_MAX_TTL_SECONDS),
      DOWNLOAD_URL_MAX_TTL_SECONDS,
    );
    const disposition = encodeURIComponent(
      buildContentDisposition(input.fileName ?? "arquivo"),
    );

    return {
      url: `memory://download/${encodeURIComponent(
        input.storageKey,
      )}?expires=${expiresInSeconds}&disposition=${disposition}`,
      method: "GET",
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
    };
  }

  async delete(storageKey: string): Promise<void> {
    this.objects.delete(storageKey);
  }

  /** Simula o PUT direto concluído pelo navegador em testes. */
  putObject(
    storageKey: string,
    bytes: Uint8Array | Buffer | string,
    contentType: string,
  ): void {
    const normalized =
      typeof bytes === "string"
        ? new TextEncoder().encode(bytes)
        : bytes instanceof Uint8Array
          ? bytes.slice()
          : new Uint8Array(bytes);

    this.objects.set(storageKey, {
      bytes: normalized,
      contentType,
    });
  }

  getObject(storageKey: string): StoredObject | undefined {
    return this.objects.get(storageKey);
  }

  clear(): void {
    this.objects.clear();
  }
}
