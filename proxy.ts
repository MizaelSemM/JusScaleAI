import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { env } from "@/lib/env";
import { extractClientIp } from "@/lib/rate-limit";
import {
  applyPublicSecurityHeaders,
  buildPublicSecurityHeaders,
  createCspNonce,
} from "@/lib/security-headers";
import { consumePublicPageRateLimit } from "@/server/services/public-links";

function securityHeaderInput(nonce: string) {
  return {
    nonce,
    storageEndpoint: env.STORAGE_S3_ENDPOINT,
    isDev: env.NODE_ENV === "development",
  };
}

function isPublicRoute(pathname: string): boolean {
  return pathname === "/c" || pathname.startsWith("/c/");
}

export async function proxy(request: NextRequest) {
  if (isPublicRoute(request.nextUrl.pathname)) {
    const nonce = createCspNonce();
    const input = securityHeaderInput(nonce);

    const isPageRead = request.method === "GET" || request.method === "HEAD";

    if (isPageRead) {
      const ip = extractClientIp(request.headers);
      const decision = await consumePublicPageRateLimit(ip);

      if (!decision.allowed) {
        const response = new NextResponse(
          "Muitas tentativas. Aguarde um instante e tente novamente.",
          {
            status: 429,
            headers: {
              "Content-Type": "text/plain; charset=utf-8",
            },
          },
        );
        applyPublicSecurityHeaders(response.headers, input);
        response.headers.set("Retry-After", String(decision.retryAfterSeconds));
        return response;
      }
    }

    // O Next.js lê o nonce do CSP no request para aplicá-lo aos scripts de
    // hidratação e aos chunks gerados no render dinâmico desta rota.
    const requestHeaders = new Headers(request.headers);
    const publicHeaders = buildPublicSecurityHeaders(input);
    requestHeaders.set(
      "Content-Security-Policy",
      publicHeaders["Content-Security-Policy"],
    );
    requestHeaders.set("x-nonce", nonce);

    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    applyPublicSecurityHeaders(response.headers, input);
    return response;
  }

  const sessionCookie = getSessionCookie(request);

  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/c/:path*",
    "/dashboard/:path*",
    "/clientes/:path*",
    "/atendimentos/:path*",
    "/formularios/:path*",
    "/auditoria/:path*",
  ],
};
