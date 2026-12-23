import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { applyDownloadSecurityHeaders } from "@/lib/security-headers";
import {
  E2eLocalFileStorage,
  isE2eLocalStorageEnabled,
  verifyE2eStorageToken,
} from "@/lib/storage/e2e-local";
import { UPLOAD_MAX_FILE_SIZE_BYTES } from "@/lib/storage/types";

function notFound() {
  return new NextResponse("Not found", { status: 404 });
}

function downloadNotFound(message: string | null) {
  const headers = new Headers();
  applyDownloadSecurityHeaders(headers);
  if (message) {
    headers.set("Content-Type", "text/plain; charset=utf-8");
  }
  return new NextResponse(message, { status: 404, headers });
}

function downloadHeaders(input: {
  contentType?: string | null;
  contentLength?: string | null;
  disposition: string | null;
}): Headers {
  const headers = new Headers();
  if (input.contentType) {
    headers.set("Content-Type", input.contentType);
  }
  if (input.contentLength) {
    headers.set("Content-Length", input.contentLength);
  }
  headers.set(
    "Content-Disposition",
    input.disposition ?? 'attachment; filename="arquivo"',
  );
  applyDownloadSecurityHeaders(headers);
  return headers;
}

function storageForRequest(): E2eLocalFileStorage | null {
  if (
    !isE2eLocalStorageEnabled() ||
    !env.E2E_FILE_STORAGE_DIR ||
    env.NODE_ENV === "test"
  ) {
    return null;
  }

  return new E2eLocalFileStorage({
    dir: env.E2E_FILE_STORAGE_DIR,
    baseUrl: env.BETTER_AUTH_URL,
  });
}

async function resolveKey(context: {
  params: Promise<{ path: string[] }>;
}): Promise<string | null> {
  const { path } = await context.params;
  if (!Array.isArray(path) || path.length !== 2) {
    return null;
  }

  try {
    return path.map((segment) => decodeURIComponent(segment)).join("/");
  } catch {
    return null;
  }
}

function authorize(
  request: NextRequest,
  method: "GET" | "PUT",
  storageKey: string,
): { valid: boolean; disposition: string | null } {
  const expiresAtSeconds = Number(request.nextUrl.searchParams.get("exp"));
  const signature = request.nextUrl.searchParams.get("sig") ?? "";
  const disposition = request.nextUrl.searchParams.get("disposition");

  const valid = verifyE2eStorageToken({
    method,
    storageKey,
    expiresAtSeconds,
    disposition,
    signature,
  });

  return {
    valid,
    disposition: valid && disposition ? disposition : null,
  };
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const storage = storageForRequest();
  const storageKey = await resolveKey(context);
  if (!storage || !storageKey || !authorize(request, "PUT", storageKey).valid) {
    return notFound();
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(contentLength) &&
    contentLength > UPLOAD_MAX_FILE_SIZE_BYTES
  ) {
    return new NextResponse("Payload too large", { status: 413 });
  }

  const buffer = await request.arrayBuffer();
  if (
    buffer.byteLength === 0 ||
    buffer.byteLength > UPLOAD_MAX_FILE_SIZE_BYTES
  ) {
    return new NextResponse("Invalid payload", { status: 400 });
  }

  await storage.writeObject(
    storageKey,
    new Uint8Array(buffer),
    request.headers.get("content-type"),
  );

  return new NextResponse(null, { status: 200 });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const storage = storageForRequest();
  const storageKey = await resolveKey(context);
  const auth =
    storage && storageKey ? authorize(request, "GET", storageKey) : null;
  if (!storage || !storageKey || !auth?.valid) {
    return downloadNotFound("Not found");
  }

  const info = await storage.head(storageKey);
  const bytes = await storage.read(storageKey);
  if (!info || !bytes) {
    return downloadNotFound("Not found");
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: downloadHeaders({
      contentType: info.contentType ?? "application/octet-stream",
      contentLength: String(bytes.byteLength),
      disposition: auth.disposition,
    }),
  });
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const storage = storageForRequest();
  const storageKey = await resolveKey(context);
  const auth =
    storage && storageKey ? authorize(request, "GET", storageKey) : null;
  if (!storage || !storageKey || !auth?.valid) {
    return downloadNotFound(null);
  }

  const info = await storage.head(storageKey);
  if (!info) {
    return downloadNotFound(null);
  }

  return new NextResponse(null, {
    status: 200,
    headers: downloadHeaders({
      contentType: info.contentType,
      contentLength: String(info.sizeBytes),
      disposition: auth.disposition,
    }),
  });
}
