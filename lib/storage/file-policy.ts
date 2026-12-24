import { ALLOWED_FILE_EXTENSIONS } from "@/lib/storage/types";

export type FileSignatureKind =
  "pdf" | "jpeg" | "png" | "webp" | "zip" | "ole" | "text";

export type AllowedFileType = {
  extension: (typeof ALLOWED_FILE_EXTENSIONS)[number];
  canonicalExtension: string;
  mimeType: string;
  kind: FileSignatureKind;
};

const EXTENSION_RULES: Record<
  string,
  { canonical: string; mimeType: string; kind: FileSignatureKind }
> = {
  pdf: { canonical: "pdf", mimeType: "application/pdf", kind: "pdf" },
  jpg: { canonical: "jpg", mimeType: "image/jpeg", kind: "jpeg" },
  jpeg: { canonical: "jpg", mimeType: "image/jpeg", kind: "jpeg" },
  png: { canonical: "png", mimeType: "image/png", kind: "png" },
  webp: { canonical: "webp", mimeType: "image/webp", kind: "webp" },
  docx: {
    canonical: "docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kind: "zip",
  },
  xlsx: {
    canonical: "xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    kind: "zip",
  },
  txt: { canonical: "txt", mimeType: "text/plain", kind: "text" },
};

const MIME_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "text/plain;charset=utf-8": "text/plain",
};

/**
 * MIME canônico esperado para uma extensão permitida. Usado apenas como
 * conveniência no cliente quando o navegador não informa `File.type`; o
 * servidor sempre valida extensão + MIME + magic bytes.
 */
export function getMimeTypeForFileName(fileName: string): string | null {
  const extension = getFileExtension(sanitizeOriginalName(fileName));
  return EXTENSION_RULES[extension]?.mimeType ?? null;
}

export function normalizeMimeType(value: string): string {
  const normalized = value.split(";")[0]?.trim().toLowerCase() ?? "";
  return MIME_ALIASES[normalized] ?? normalized;
}

/**
 * Extrai a extensão (minúscula) de um nome já sanitizado. Retorna string vazia
 * se não houver extensão reconhecível.
 */
export function getFileExtension(fileName: string): string {
  const base = fileName.trim().toLowerCase();
  const lastDot = base.lastIndexOf(".");

  if (lastDot <= 0 || lastDot === base.length - 1) {
    return "";
  }

  return base.slice(lastDot + 1);
}

/**
 * Sanitiza o nome original exibido no CRM: remove diretórios (Unix e Windows),
 * caracteres de controle, espaços nas pontas e limita o tamanho preservando a
 * extensão. Nunca é usado como chave de storage.
 */
export function sanitizeOriginalName(input: unknown): string {
  if (typeof input !== "string") {
    return "arquivo";
  }

  const withoutControls = input
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/\\/g, "/");

  const segments = withoutControls.split("/");
  let base = (segments[segments.length - 1] ?? "").trim();

  base = base.replace(/\s+/g, " ");

  if (base === "" || base === "." || base === "..") {
    return "arquivo";
  }

  // Remove pontos/espaços finais (incompatíveis com Windows e Content-Disposition).
  base = base.replace(/[.\s]+$/g, "");

  if (base === "" || base === "." || base === "..") {
    return "arquivo";
  }

  if (base.length > 255) {
    const lastDot = base.lastIndexOf(".");
    const extension =
      lastDot > 0 && base.length - lastDot <= 10 ? base.slice(lastDot) : "";
    const maxBaseLength = 255 - extension.length;
    base = `${base.slice(0, maxBaseLength)}${extension}`;
  }

  return base;
}

/**
 * Resolve e valida extensão + MIME declarados. Retorna null quando qualquer um
 * dos dois não está na allowlist ou quando não são compatíveis.
 */
export function resolveAllowedFileType(input: {
  fileName: string;
  mimeType: string;
}): AllowedFileType | null {
  const sanitized = sanitizeOriginalName(input.fileName);
  const extension = getFileExtension(sanitized);
  const rule = EXTENSION_RULES[extension];

  if (!rule) {
    return null;
  }

  const normalizedMime = normalizeMimeType(input.mimeType);

  if (normalizedMime !== rule.mimeType) {
    return null;
  }

  return {
    extension: extension as AllowedFileType["extension"],
    canonicalExtension: rule.canonical,
    mimeType: rule.mimeType,
    kind: rule.kind,
  };
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) {
    return false;
  }

  return signature.every((value, index) => bytes[index] === value);
}

export function detectFileSignature(
  bytes: Uint8Array,
): FileSignatureKind | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return "pdf";
  }

  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "jpeg";
  }

  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "png";
  }

  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes.length >= 12 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }

  if (
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWith(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWith(bytes, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return "zip";
  }

  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return "ole";
  }

  return null;
}

export function looksLikePlainText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) {
    return false;
  }

  let printable = 0;

  for (const byte of bytes) {
    if (byte === 0x00) {
      return false;
    }

    if (byte === 0x09 || byte === 0x0a || byte === 0x0d) {
      printable += 1;
      continue;
    }

    if (byte < 0x20 || byte === 0x7f) {
      return false;
    }

    printable += 1;
  }

  return printable > 0;
}

/**
 * Confere se os bytes reais do arquivo correspondem à extensão/MIME
 * declarados (magic bytes). Para .txt exige conteúdo textual sem NUL/controles.
 */
export function matchesDeclaredFileType(
  declared: AllowedFileType,
  bytes: Uint8Array,
): boolean {
  if (bytes.length === 0) {
    return false;
  }

  if (declared.kind === "text") {
    return looksLikePlainText(bytes);
  }

  return detectFileSignature(bytes) === declared.kind;
}

function asciiFallback(fileName: string): string {
  const sanitized = sanitizeOriginalName(fileName);
  const fallback = sanitized
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "_")
    .trim();

  return fallback || "arquivo";
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * Monta `Content-Disposition: attachment` com fallback ASCII e filename* UTF-8.
 */
export function buildContentDisposition(fileName: string): string {
  const sanitized = sanitizeOriginalName(fileName);
  return `attachment; filename="${asciiFallback(sanitized)}"; filename*=UTF-8''${encodeRfc5987(sanitized)}`;
}

const ZIP_EOCD_SIGNATURE = 0x06054b50;
const ZIP_CENTRAL_DIR_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_HEADER_SIGNATURE = 0x04034b50;
const ZIP_EOCD_MIN_SIZE = 22;
const ZIP_MAX_COMMENT_SIZE = 65_535;
const ZIP_MAX_ENTRIES = 10_000;
const ZIP_MAX_ENTRY_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
const ZIP_MAX_COMPRESSION_RATIO = 100;
const ZIP_RATIO_MIN_UNCOMPRESSED_BYTES = 1024 * 1024;
const ZIP_SUSPICIOUS_ENTRY_EXTENSIONS = [
  ".exe",
  ".dll",
  ".js",
  ".jse",
  ".vbs",
  ".vbe",
  ".ps1",
  ".bat",
  ".cmd",
  ".scr",
  ".com",
  ".lnk",
  ".jar",
  ".msi",
  ".hta",
] as const;

function readZipU16(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 2 > bytes.length) {
    return null;
  }
  return bytes[offset]! | (bytes[offset + 1]! << 8);
}

function readZipU32(bytes: Uint8Array, offset: number): number | null {
  if (offset < 0 || offset + 4 > bytes.length) {
    return null;
  }
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  );
}

function decodeZipName(bytes: Uint8Array): string | null {
  try {
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return decoded;
  } catch {
    return null;
  }
}

function isSuspiciousZipEntryName(name: string): boolean {
  const normalized = name.replace(/\\/g, "/").toLowerCase();

  if (
    normalized.includes("\u0000") ||
    normalized.startsWith("/") ||
    normalized.split("/").some((segment) => segment === "..")
  ) {
    return true;
  }

  // Macros VBA, controles ActiveX e binários executáveis dentro de um
  // contêiner OOXML (docx/xlsx) são sempre rejeitados.
  if (
    normalized.includes("vbaproject") ||
    normalized.includes("activex") ||
    normalized.includes("/embeddings/") ||
    normalized.startsWith("embeddings/")
  ) {
    return true;
  }

  return ZIP_SUSPICIOUS_ENTRY_EXTENSIONS.some((extension) =>
    normalized.endsWith(extension),
  );
}

/**
 * Inspeção estrutural simples de contêiner ZIP para OOXML (docx/xlsx).
 * Rejeita: assinatura/estrutura inválida, criptografia, zip64, entradas com
 * path traversal, macros VBA (vbaProject.bin), ActiveX, extensões executáveis,
 * excesso de entradas, tamanho descomprimido declarado absurdo e razão de
 * compressão suspeita (zip bomb simples). Não descompacta conteúdo.
 */
export function inspectOfficeFile(
  declared: AllowedFileType,
  bytes: Uint8Array,
): boolean {
  if (declared.kind !== "zip") {
    return false;
  }

  if (bytes.length < ZIP_EOCD_MIN_SIZE) {
    return false;
  }

  let eocdOffset = -1;
  const searchStart = Math.max(
    0,
    bytes.length - ZIP_EOCD_MIN_SIZE - ZIP_MAX_COMMENT_SIZE,
  );

  for (
    let offset = bytes.length - ZIP_EOCD_MIN_SIZE;
    offset >= searchStart;
    offset -= 1
  ) {
    if (readZipU32(bytes, offset) !== ZIP_EOCD_SIGNATURE) {
      continue;
    }

    const commentLength = readZipU16(bytes, offset + 20);
    if (
      commentLength !== null &&
      offset + ZIP_EOCD_MIN_SIZE + commentLength === bytes.length
    ) {
      eocdOffset = offset;
      break;
    }
  }

  if (eocdOffset < 0) {
    return false;
  }

  const diskNumber = readZipU16(bytes, eocdOffset + 4);
  const centralDirDisk = readZipU16(bytes, eocdOffset + 6);
  const entriesOnDisk = readZipU16(bytes, eocdOffset + 8);
  const totalEntries = readZipU16(bytes, eocdOffset + 10);
  const centralDirSize = readZipU32(bytes, eocdOffset + 12);
  const centralDirOffset = readZipU32(bytes, eocdOffset + 16);

  if (
    diskNumber === null ||
    centralDirDisk === null ||
    entriesOnDisk === null ||
    totalEntries === null ||
    centralDirSize === null ||
    centralDirOffset === null
  ) {
    return false;
  }

  if (
    diskNumber !== 0 ||
    centralDirDisk !== 0 ||
    entriesOnDisk !== totalEntries ||
    totalEntries === 0 ||
    totalEntries === 0xffff ||
    totalEntries > ZIP_MAX_ENTRIES ||
    centralDirSize === 0xffffffff ||
    centralDirOffset === 0xffffffff
  ) {
    return false;
  }

  const centralDirEnd = centralDirOffset + centralDirSize;
  if (
    centralDirEnd > bytes.length ||
    centralDirEnd > eocdOffset ||
    centralDirOffset > centralDirEnd
  ) {
    return false;
  }

  let cursor = centralDirOffset;
  let totalUncompressed = 0;
  let hasContentTypes = false;
  let hasDocxDocument = false;
  let hasXlsxWorkbook = false;

  for (let index = 0; index < totalEntries; index += 1) {
    if (cursor + 46 > centralDirEnd) {
      return false;
    }

    if (readZipU32(bytes, cursor) !== ZIP_CENTRAL_DIR_SIGNATURE) {
      return false;
    }

    const flags = readZipU16(bytes, cursor + 8);
    const compressionMethod = readZipU16(bytes, cursor + 10);
    const compressedSize = readZipU32(bytes, cursor + 20);
    const uncompressedSize = readZipU32(bytes, cursor + 24);
    const fileNameLength = readZipU16(bytes, cursor + 28);
    const extraLength = readZipU16(bytes, cursor + 30);
    const commentLength = readZipU16(bytes, cursor + 32);
    const localHeaderOffset = readZipU32(bytes, cursor + 42);

    if (
      flags === null ||
      compressionMethod === null ||
      compressedSize === null ||
      uncompressedSize === null ||
      fileNameLength === null ||
      extraLength === null ||
      commentLength === null ||
      localHeaderOffset === null
    ) {
      return false;
    }

    if ((flags & 0x1) !== 0) {
      return false; // ZIP criptografado
    }

    if (compressionMethod !== 0 && compressionMethod !== 8) {
      return false;
    }

    if (fileNameLength <= 0 || fileNameLength > 1024) {
      return false;
    }

    const entryEnd = cursor + 46 + fileNameLength + extraLength + commentLength;
    if (entryEnd > centralDirEnd) {
      return false;
    }

    const fileName = decodeZipName(
      bytes.subarray(cursor + 46, cursor + 46 + fileNameLength),
    );
    if (!fileName || isSuspiciousZipEntryName(fileName)) {
      return false;
    }

    const normalizedName = fileName.replace(/\\/g, "/").toLowerCase();
    if (normalizedName === "[content_types].xml") {
      hasContentTypes = true;
    } else if (normalizedName === "word/document.xml") {
      hasDocxDocument = true;
    } else if (normalizedName === "xl/workbook.xml") {
      hasXlsxWorkbook = true;
    }

    if (uncompressedSize > ZIP_MAX_ENTRY_UNCOMPRESSED_BYTES) {
      return false;
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES) {
      return false;
    }

    if (compressedSize === 0 && uncompressedSize > 0) {
      return false;
    }

    if (compressedSize > bytes.length) {
      return false;
    }

    if (
      uncompressedSize > ZIP_RATIO_MIN_UNCOMPRESSED_BYTES &&
      uncompressedSize > Math.max(1, compressedSize) * ZIP_MAX_COMPRESSION_RATIO
    ) {
      return false;
    }

    // Confere o cabeçalho local e se os dados declarados cabem no arquivo.
    if (localHeaderOffset + 30 > centralDirOffset) {
      return false;
    }
    if (readZipU32(bytes, localHeaderOffset) !== ZIP_LOCAL_HEADER_SIGNATURE) {
      return false;
    }
    const localNameLength = readZipU16(bytes, localHeaderOffset + 26);
    const localExtraLength = readZipU16(bytes, localHeaderOffset + 28);
    if (localNameLength === null || localExtraLength === null) {
      return false;
    }
    const localDataEnd =
      localHeaderOffset +
      30 +
      localNameLength +
      localExtraLength +
      compressedSize;
    if (localDataEnd > bytes.length) {
      return false;
    }

    cursor = entryEnd;
  }

  if (cursor > centralDirEnd) {
    return false;
  }

  if (!hasContentTypes) {
    return false;
  }

  if (declared.canonicalExtension === "docx" && !hasDocxDocument) {
    return false;
  }

  if (declared.canonicalExtension === "xlsx" && !hasXlsxWorkbook) {
    return false;
  }

  return true;
}
