import { createHash, createHmac, randomUUID } from "node:crypto";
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
import { buildContentDisposition } from "@/lib/storage/file-policy";

export type S3StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeKeyPath(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeRfc3986(segment))
    .join("/");
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac("sha256", key).update(value).digest();
}

function formatAmzDate(date: Date): string {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

export function buildSignedRequestUrl(input: {
  config: S3StorageConfig;
  method: "GET" | "PUT" | "HEAD" | "DELETE";
  storageKey: string;
  expiresInSeconds: number;
  headers?: Record<string, string>;
  query?: Record<string, string>;
  now?: Date;
}): string {
  const {
    config,
    method,
    storageKey,
    expiresInSeconds,
    headers = {},
    query = {},
    now = new Date(),
  } = input;

  const endpoint = new URL(config.endpoint);
  const basePath = endpoint.pathname.replace(/\/+$/, "");
  const canonicalUri = `${basePath}/${encodeRfc3986(config.bucket)}/${encodeKeyPath(
    storageKey,
  )}`;
  const host = endpoint.host;
  const amzDate = formatAmzDate(now);
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  const normalizedHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    normalizedHeaders[key.toLowerCase()] = value.trim();
  }
  normalizedHeaders.host = host;

  const sortedHeaderNames = Object.keys(normalizedHeaders).sort();
  const signedHeaders = sortedHeaderNames.join(";");
  const canonicalHeaders = sortedHeaderNames
    .map((name) => `${name}:${normalizedHeaders[name]}\n`)
    .join("");

  const queryEntries: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${config.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresInSeconds)],
    ["X-Amz-SignedHeaders", signedHeaders],
    ...Object.entries(query),
  ];

  const canonicalQuery = queryEntries
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(value)] as const)
    .sort(([aKey, aValue], [bKey, bValue]) => {
      if (aKey !== bKey) {
        return aKey < bKey ? -1 : 1;
      }
      return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
    })
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = hmac(
    hmac(
      hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), config.region),
      "s3",
    ),
    "aws4_request",
  );
  const signature = createHmac("sha256", signingKey)
    .update(stringToSign)
    .digest("hex");

  return `${endpoint.origin}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function clampExpiry(
  value: number | undefined,
  fallback: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(Math.floor(value), 1), max);
}

/**
 * Adapter de produção para Supabase Storage/S3/MinIO usando SigV4 nativo
 * (`node:crypto`) — nenhuma SDK adicional. Bucket é privado: apenas URLs
 * pré-assinadas de curta duração são geradas.
 */
export class S3FileStorage implements FileStorage {
  private readonly config: S3StorageConfig;

  constructor(config: S3StorageConfig) {
    this.config = config;
  }

  async createUploadTarget(
    input: CreateUploadTargetInput,
  ): Promise<UploadTarget> {
    const expiresInSeconds = clampExpiry(
      input.expiresInSeconds,
      UPLOAD_URL_TTL_SECONDS,
      900,
    );
    const now = new Date();
    const headers = { "Content-Type": input.contentType };
    const url = buildSignedRequestUrl({
      config: this.config,
      method: "PUT",
      storageKey: input.storageKey,
      expiresInSeconds,
      headers,
      now,
    });

    return {
      url,
      method: "PUT",
      headers,
      expiresAt: new Date(now.getTime() + expiresInSeconds * 1000),
    };
  }

  async head(storageKey: string): Promise<StoredObjectInfo | null> {
    const url = buildSignedRequestUrl({
      config: this.config,
      method: "HEAD",
      storageKey,
      expiresInSeconds: 60,
    });
    const response = await fetch(url, { method: "HEAD", cache: "no-store" });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error("Falha ao consultar objeto no storage.");
    }

    const rawSize = response.headers.get("content-length");
    const sizeBytes = rawSize ? Number(rawSize) : Number.NaN;

    if (!Number.isInteger(sizeBytes) || sizeBytes < 0) {
      throw new Error("Tamanho de objeto inválido no storage.");
    }

    return {
      sizeBytes,
      contentType: response.headers.get("content-type"),
    };
  }

  async read(
    storageKey: string,
    options?: { maxBytes?: number },
  ): Promise<Uint8Array | null> {
    const maxBytes = Math.max(1, Math.floor(options?.maxBytes ?? 4096));
    const headers = { range: `bytes=0-${maxBytes - 1}` };
    const url = buildSignedRequestUrl({
      config: this.config,
      method: "GET",
      storageKey,
      expiresInSeconds: 60,
      headers,
    });
    const response = await fetch(url, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error("Falha ao ler objeto no storage.");
    }

    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer);
  }

  async getDownloadUrl(input: GetDownloadUrlInput): Promise<DownloadUrl> {
    const expiresInSeconds = clampExpiry(
      input.expiresInSeconds,
      DOWNLOAD_URL_MAX_TTL_SECONDS,
      DOWNLOAD_URL_MAX_TTL_SECONDS,
    );
    const now = new Date();
    const query: Record<string, string> = {
      "response-content-disposition": buildContentDisposition(
        input.fileName ?? "arquivo",
      ),
    };
    const url = buildSignedRequestUrl({
      config: this.config,
      method: "GET",
      storageKey: input.storageKey,
      expiresInSeconds,
      query,
      now,
    });

    return {
      url,
      method: "GET",
      expiresAt: new Date(now.getTime() + expiresInSeconds * 1000),
    };
  }

  async delete(storageKey: string): Promise<void> {
    const url = buildSignedRequestUrl({
      config: this.config,
      method: "DELETE",
      storageKey,
      expiresInSeconds: 60,
    });
    const response = await fetch(url, { method: "DELETE", cache: "no-store" });

    if (!response.ok && response.status !== 404) {
      throw new Error("Falha ao remover objeto do storage.");
    }
  }
}

export function createStorageKey(organizationId: string, fileId: string) {
  return `${organizationId}/${fileId}`;
}

export function generateFileId(): string {
  return randomUUID();
}
