import { randomBytes } from "node:crypto";

/**
 * Cabeçalhos de segurança das respostas públicas de coleta e dos downloads.
 * Mantidos em módulo puro para serem usados pelo proxy, pelas rotas e testados
 * sem subir o servidor.
 */

export const PUBLIC_SECURITY_HEADERS = {
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
} as const;

/**
 * Nonce CSP por request. 16 bytes aleatórios em base64 atendem ao requisito
 * de imprevisibilidade do CSP sem inflar o cabeçalho.
 */
export function createCspNonce(): string {
  return randomBytes(16).toString("base64");
}

export const DOWNLOAD_SECURITY_CSP =
  "default-src 'none'; frame-ancestors 'none'; sandbox";

export function buildPublicCsp(input: {
  nonce: string;
  storageEndpoint?: string | null;
  isDev?: boolean;
}): string {
  const connectSources = new Set<string>(["'self'"]);

  if (input.storageEndpoint) {
    try {
      const endpoint = new URL(input.storageEndpoint);
      if (endpoint.protocol === "https:" || endpoint.protocol === "http:") {
        connectSources.add(endpoint.origin);
      }
    } catch {
      // Endpoint inválido já é rejeitado por lib/env.ts; aqui apenas não
      // adicionamos origem extra à CSP.
    }
  }

  const scriptSources = [
    "'self'",
    `'nonce-${input.nonce}'`,
    "'strict-dynamic'",
  ];
  if (input.isDev) {
    scriptSources.push("'unsafe-eval'");
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    `style-src 'self' 'nonce-${input.nonce}'`,
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${[...connectSources].join(" ")}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function buildPublicSecurityHeaders(input: {
  nonce: string;
  storageEndpoint?: string | null;
  isDev?: boolean;
}): Record<string, string> {
  return {
    ...PUBLIC_SECURITY_HEADERS,
    "Content-Security-Policy": buildPublicCsp(input),
  };
}

export function applyPublicSecurityHeaders(
  headers: Headers,
  input: { nonce: string; storageEndpoint?: string | null; isDev?: boolean },
): void {
  const values = buildPublicSecurityHeaders(input);
  for (const [key, value] of Object.entries(values)) {
    headers.set(key, value);
  }
}

export function applyDownloadSecurityHeaders(headers: Headers): void {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", DOWNLOAD_SECURITY_CSP);
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Cache-Control", "private, no-store, max-age=0");
}
