import { env } from "@/lib/env";
import {
  E2eLocalFileStorage,
  isE2eLocalStorageEnabled,
} from "@/lib/storage/e2e-local";
import { MemoryFileStorage } from "@/lib/storage/memory";
import { S3FileStorage } from "@/lib/storage/s3";
import type { FileStorage } from "@/lib/storage/types";

let cachedStorage: FileStorage | undefined;

function hasS3Config(): boolean {
  return Boolean(
    env.STORAGE_S3_ENDPOINT &&
    env.STORAGE_S3_BUCKET &&
    env.STORAGE_S3_ACCESS_KEY_ID &&
    env.STORAGE_S3_SECRET_ACCESS_KEY,
  );
}

function createFileStorage(): FileStorage {
  if (env.NODE_ENV === "test") {
    return new MemoryFileStorage();
  }

  if (isE2eLocalStorageEnabled() && env.E2E_FILE_STORAGE_DIR) {
    return new E2eLocalFileStorage({
      dir: env.E2E_FILE_STORAGE_DIR,
      baseUrl: env.BETTER_AUTH_URL,
    });
  }

  if (hasS3Config()) {
    return new S3FileStorage({
      endpoint: env.STORAGE_S3_ENDPOINT as string,
      region: env.STORAGE_S3_REGION,
      bucket: env.STORAGE_S3_BUCKET as string,
      accessKeyId: env.STORAGE_S3_ACCESS_KEY_ID as string,
      secretAccessKey: env.STORAGE_S3_SECRET_ACCESS_KEY as string,
    });
  }

  throw new Error(
    "Storage privado não configurado: defina as variáveis STORAGE_S3_* (adapter em memória disponível apenas em testes).",
  );
}

export function getFileStorage(): FileStorage {
  cachedStorage ??= createFileStorage();
  return cachedStorage;
}

/** Limpa o singleton para isolar testes. Uso restrito a testes. */
export function resetFileStorageForTests(): void {
  cachedStorage = undefined;
}

export function isMemoryFileStorage(
  storage: FileStorage,
): storage is MemoryFileStorage {
  return storage instanceof MemoryFileStorage;
}

export * from "@/lib/storage/types";
export * from "@/lib/storage/file-policy";
export * from "@/lib/storage/s3";
export * from "@/lib/storage/memory";
export * from "@/lib/storage/e2e-local";
