export const UPLOAD_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const UPLOAD_MAX_SUBMISSION_SIZE_BYTES = 50 * 1024 * 1024;
export const UPLOAD_MAX_FILES_PER_FIELD = 5;
export const UPLOAD_MAX_FILES_PER_SUBMISSION = 20;
export const UPLOAD_URL_TTL_SECONDS = 300;
export const DOWNLOAD_URL_MAX_TTL_SECONDS = 60;
export const UPLOAD_STALE_AFTER_HOURS = 24;

export const ALLOWED_FILE_EXTENSIONS = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "txt",
] as const;

export type AllowedFileExtension = (typeof ALLOWED_FILE_EXTENSIONS)[number];

export type UploadTarget = {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: Date;
};

export type StoredObjectInfo = {
  sizeBytes: number;
  contentType: string | null;
};

export type DownloadUrl = {
  url: string;
  method: "GET";
  expiresAt: Date;
};

export type CreateUploadTargetInput = {
  storageKey: string;
  contentType: string;
  expiresInSeconds?: number;
};

export type GetDownloadUrlInput = {
  storageKey: string;
  expiresInSeconds?: number;
  fileName?: string;
};

/**
 * Interface de armazenamento privado. Nenhum método devolve URL pública
 * permanente: upload e download usam URLs assinadas de curta duração.
 */
export interface FileStorage {
  createUploadTarget(input: CreateUploadTargetInput): Promise<UploadTarget>;
  head(storageKey: string): Promise<StoredObjectInfo | null>;
  /**
   * Lê os primeiros bytes do objeto para validação de magic bytes no
   * servidor. Nunca deve ser exposto ao navegador.
   */
  read(
    storageKey: string,
    options?: { maxBytes?: number },
  ): Promise<Uint8Array | null>;
  getDownloadUrl(input: GetDownloadUrlInput): Promise<DownloadUrl>;
  delete(storageKey: string): Promise<void>;
}
