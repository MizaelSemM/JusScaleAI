import type { NextRequest } from "next/server";
import { withSession } from "@/lib/access";
import { buildContentDisposition } from "@/lib/storage/file-policy";
import { DomainError } from "@/server/errors";
import { getFileDownloadUrl } from "@/server/services/responses";

/**
 * Download autenticado. A sessão/organização é validada pelo withSession()
 * antes de gerar a URL assinada de <= 60s (auditada em getFileDownloadUrl).
 * A resposta sempre sai como attachment + nosniff, sem expor a URL do bucket.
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
          return new Response("Arquivo indisponível para download.", {
            status: 404,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          });
        }

        const headers = new Headers({
          "Content-Type": download.mimeType,
          "Content-Disposition": buildContentDisposition(download.fileName),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-store, max-age=0",
          "Referrer-Policy": "no-referrer",
        });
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
      return new Response(error.message, {
        status,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    return new Response("Não foi possível baixar o arquivo.", {
      status: 500,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
}
