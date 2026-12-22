import type { NextRequest } from "next/server";
import { withSession } from "@/lib/access";
import { applyDownloadSecurityHeaders } from "@/lib/security-headers";
import { buildContentDisposition } from "@/lib/storage/file-policy";
import { DomainError } from "@/server/errors";
import { getFileDownloadUrl } from "@/server/services/responses";

function errorResponse(message: string, status: number): Response {
  const headers = new Headers({
    "Content-Type": "text/plain; charset=utf-8",
  });
  applyDownloadSecurityHeaders(headers);
  return new Response(message, { status, headers });
}

/**
 * Download autenticado. A sessão/organização é validada pelo withSession()
 * antes de gerar a URL assinada de <= 60s (auditada em getFileDownloadUrl).
 * A resposta sempre sai como attachment + nosniff + CSP restritiva, sem expor
 * a URL do bucket; erros também recebem os cabeçalhos de segurança.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> },
) {
  const { fileId } = await context.params;
  const organizationId = request.nextUrl.searchParams.get("org") ?? undefined;

  try {
    return await withSession(
      async () => {
        const download = await getFileDownloadUrl({ fileId });
        const upstream = await fetch(download.url, {
          method: "GET",
          cache: "no-store",
        });

        if (!upstream.ok || !upstream.body) {
          return errorResponse("Arquivo indisponível para download.", 404);
        }

        const headers = new Headers({
          "Content-Type": download.mimeType,
          "Content-Disposition": buildContentDisposition(download.fileName),
        });
        applyDownloadSecurityHeaders(headers);
        const contentLength = upstream.headers.get("content-length");

        if (contentLength) {
          headers.set("Content-Length", contentLength);
        }

        return new Response(upstream.body, { status: 200, headers });
      },
      { organizationId },
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      typeof (error as { digest?: unknown }).digest === "string" &&
      (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    if (error instanceof DomainError) {
      const status =
        error.code === "FILE_NOT_FOUND"
          ? 404
          : error.code === "FORBIDDEN"
            ? 403
            : error.code === "FILE_UNAVAILABLE"
              ? 503
              : 400;
      return errorResponse(error.message, status);
    }

    return errorResponse("Não foi possível baixar o arquivo.", 500);
  }
}
