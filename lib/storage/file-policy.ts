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
  doc: {
    canonical: "doc",
    mimeType: "application/msword",
    kind: "ole",
  },
  docx: {
    canonical: "docx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    kind: "zip",
  },
  xls: {
    canonical: "xls",
    mimeType: "application/vnd.ms-excel",
    kind: "ole",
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
