import { describe, expect, it } from "vitest";
import {
  applyDownloadSecurityHeaders,
  applyPublicSecurityHeaders,
  buildPublicCsp,
  buildPublicSecurityHeaders,
  createCspNonce,
  DOWNLOAD_SECURITY_CSP,
  PUBLIC_SECURITY_HEADERS,
} from "@/lib/security-headers";

describe("lib/security-headers", () => {
  it("define os cabeçalhos públicos obrigatórios", () => {
    expect(PUBLIC_SECURITY_HEADERS).toEqual({
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
    });
  });

  it("gera nonce CSP aleatório de 16 bytes em base64", () => {
    const first = createCspNonce();
    const second = createCspNonce();

    expect(first).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(Buffer.from(first, "base64")).toHaveLength(16);
    expect(first).not.toBe(second);
  });

  it("monta CSP restritiva com nonce, strict-dynamic e sem unsafe-inline", () => {
    const csp = buildPublicCsp({ nonce: "NONCE123" });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(
      "script-src 'self' 'nonce-NONCE123' 'strict-dynamic'",
    );
    expect(csp).toContain("style-src 'self' 'nonce-NONCE123'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("permite unsafe-eval apenas em desenvolvimento", () => {
    expect(buildPublicCsp({ nonce: "N", isDev: true })).toContain(
      "'unsafe-eval'",
    );
    expect(buildPublicCsp({ nonce: "N", isDev: false })).not.toContain(
      "'unsafe-eval'",
    );
  });

  it("adiciona a origem do storage em connect-src e ignora endpoint inválido", () => {
    const withStorage = buildPublicCsp({
      nonce: "N",
      storageEndpoint: "https://projeto.supabase.co/storage/v1/s3",
    });
    expect(withStorage).toContain(
      "connect-src 'self' https://projeto.supabase.co",
    );

    const duplicated = buildPublicCsp({
      nonce: "N",
      storageEndpoint: "https://projeto.supabase.co/storage/v1/s3?x=1",
    });
    expect(duplicated.match(/https:\/\/projeto\.supabase\.co/g)).toHaveLength(
      1,
    );

    const invalid = buildPublicCsp({
      nonce: "N",
      storageEndpoint: "javascript:alert(1)",
    });
    expect(invalid).toContain("connect-src 'self'");
    expect(invalid).not.toContain("javascript:");

    const malformed = buildPublicCsp({
      nonce: "N",
      storageEndpoint: "não é url",
    });
    expect(malformed).toContain("connect-src 'self'");
  });

  it("aplica os cabeçalhos públicos em um Headers existente sem remover outros", () => {
    const headers = new Headers({ "X-Custom": "mantido" });
    applyPublicSecurityHeaders(headers, {
      nonce: "NONCE",
      storageEndpoint: "https://storage.exemplo.com/s3",
    });

    for (const [key, value] of Object.entries(PUBLIC_SECURITY_HEADERS)) {
      expect(headers.get(key)).toBe(value);
    }
    expect(headers.get("Content-Security-Policy")).toBe(
      buildPublicSecurityHeaders({
        nonce: "NONCE",
        storageEndpoint: "https://storage.exemplo.com/s3",
      })["Content-Security-Policy"],
    );
    expect(headers.get("X-Custom")).toBe("mantido");
  });

  it("aplica CSP sandbox e no-store nos downloads", () => {
    const headers = new Headers();
    applyDownloadSecurityHeaders(headers);

    expect(headers.get("Content-Security-Policy")).toBe(DOWNLOAD_SECURITY_CSP);
    expect(DOWNLOAD_SECURITY_CSP).toBe(
      "default-src 'none'; frame-ancestors 'none'; sandbox",
    );
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(headers.get("Cache-Control")).toBe("private, no-store, max-age=0");
  });
});
