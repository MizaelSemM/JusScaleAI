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
 * Responde com redirect 302 direto ao storage para não fazer proxy de
 * arquivos grandes pela função serverless (limites de duração/streaming da
 * Vercel); a URL assinada já leva `response-content-disposition=attachment`
 * e o redirect/erros recebem attachment + nosniff + CSP restritiva,
 * Referrer-Policy e cache privado. Erros de domínio são mapeados sem expor
 * detalhes internos.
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
        const headers = new Headers({
          Location: download.url,
          "Content-Disposition": buildContentDisposition(download.fileName),
        });
        applyDownloadSecurityHeaders(headers);

        return new Response(null, { status: 302, headers });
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
