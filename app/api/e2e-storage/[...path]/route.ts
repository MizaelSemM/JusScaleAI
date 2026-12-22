import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import {
  E2eLocalFileStorage,
  isE2eLocalStorageEnabled,
  verifyE2eStorageToken,
} from "@/lib/storage/e2e-local";
import { UPLOAD_MAX_FILE_SIZE_BYTES } from "@/lib/storage/types";

function notFound() {
  return new NextResponse("Not found", { status: 404 });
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
): boolean {
  const expiresAtSeconds = Number(request.nextUrl.searchParams.get("exp"));
  const signature = request.nextUrl.searchParams.get("sig") ?? "";

  return verifyE2eStorageToken({
    method,
    storageKey,
    expiresAtSeconds,
    signature,
  });
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const storage = storageForRequest();
  const storageKey = await resolveKey(context);
  if (!storage || !storageKey || !authorize(request, "PUT", storageKey)) {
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
  if (!storage || !storageKey || !authorize(request, "GET", storageKey)) {
    return notFound();
  }

  const info = await storage.head(storageKey);
  const bytes = await storage.read(storageKey);
  if (!info || !bytes) {
    return notFound();
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": info.contentType ?? "application/octet-stream",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "no-store",
    },
  });
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const storage = storageForRequest();
  const storageKey = await resolveKey(context);
  if (!storage || !storageKey || !authorize(request, "GET", storageKey)) {
    return new NextResponse(null, { status: 404 });
  }

  const info = await storage.head(storageKey);
  if (!info) {
    return new NextResponse(null, { status: 404 });
  }

  const headers = new Headers({
    "Content-Length": String(info.sizeBytes),
    "Cache-Control": "no-store",
  });
  if (info.contentType) {
    headers.set("Content-Type", info.contentType);
  }

  return new NextResponse(null, { status: 200, headers });
}
