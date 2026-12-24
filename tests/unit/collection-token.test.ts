import { describe, expect, it } from "vitest";
import {
  COLLECTION_LINK_DEFAULT_TTL_DAYS,
  COLLECTION_LINK_MAX_TTL_DAYS,
  computeCollectionLinkState,
  computeExpiresAt,
  generateCollectionToken,
  hashCollectionToken,
  isCollectionLinkExpired,
  verifyCollectionToken,
} from "@/lib/collection-token";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

describe("lib/collection-token", () => {
  it("gera token aleatório de 32 bytes em base64url", () => {
    const a = generateCollectionToken();
    const b = generateCollectionToken();

    expect(a).toMatch(TOKEN_PATTERN);
    expect(a).not.toBe(b);
    expect(a).not.toContain("+");
    expect(a).not.toContain("/");
    expect(a).not.toContain("=");
  });

  it("faz hash SHA-256 determinístico e não revela o token", () => {
    const token = generateCollectionToken();
    const hash = hashCollectionToken(token);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(hashCollectionToken(token));
    expect(hash).not.toContain(token);
    expect(hashCollectionToken("outro-token")).not.toBe(hash);
  });

  it("verifica token em tempo constante e rejeita entradas inválidas", () => {
    const token = generateCollectionToken();
    const hash = hashCollectionToken(token);

    expect(verifyCollectionToken(token, hash)).toBe(true);
    expect(verifyCollectionToken(`${token}x`, hash)).toBe(false);
    expect(verifyCollectionToken("token-errado", hash)).toBe(false);
    expect(verifyCollectionToken(token, "hash-invalido")).toBe(false);
    expect(verifyCollectionToken(token, hash.slice(0, 62))).toBe(false);
    expect(verifyCollectionToken(null, hash)).toBe(false);
    expect(verifyCollectionToken(token, null)).toBe(false);
    expect(verifyCollectionToken(undefined, undefined)).toBe(false);
  });

  it("calcula estado de link ativo, expirado e revogado", () => {
    const future = new Date("2099-01-01T00:00:00.000Z");
    const past = new Date("2020-01-01T00:00:00.000Z");

    const active = computeCollectionLinkState({
      status: "ATIVO",
      expiresAt: future,
      revokedAt: null,
    });
    expect(active).toMatchObject({
      status: "ATIVO",
      active: true,
      expired: false,
      revoked: false,
    });

    const expired = computeCollectionLinkState({
      status: "ATIVO",
      expiresAt: past,
    });
    expect(expired).toMatchObject({
      expired: true,
      active: false,
      revoked: false,
    });

    const revoked = computeCollectionLinkState({
      status: "REVOGADO",
      expiresAt: future,
    });
    expect(revoked).toMatchObject({
      status: "REVOGADO",
      revoked: true,
      active: false,
    });

    const revokedByDate = computeCollectionLinkState({
      status: "ATIVO",
      expiresAt: future,
      revokedAt: past,
    });
    expect(revokedByDate).toMatchObject({ revoked: true, active: false });

    expect(computeCollectionLinkState({})).toMatchObject({
      status: "ATIVO",
      active: true,
    });
  });

  it("detecta expiração por data, inclusive limite exato", () => {
    expect(isCollectionLinkExpired(new Date("2020-01-01T00:00:00.000Z"))).toBe(
      true,
    );
    expect(isCollectionLinkExpired(new Date("2099-01-01T00:00:00.000Z"))).toBe(
      false,
    );
    expect(isCollectionLinkExpired(null)).toBe(false);
    expect(isCollectionLinkExpired(undefined)).toBe(false);
  });

  it("calcula expiração com padrão de 7 dias e teto de 30 dias", () => {
    const before = Date.now();
    const defaultExpiry = computeExpiresAt();
    const after = Date.now();

    const expectedDefault =
      before + COLLECTION_LINK_DEFAULT_TTL_DAYS * 86_400_000;
    const expectedUpper = after + COLLECTION_LINK_DEFAULT_TTL_DAYS * 86_400_000;
    expect(defaultExpiry.getTime()).toBeGreaterThanOrEqual(expectedDefault);
    expect(defaultExpiry.getTime()).toBeLessThanOrEqual(expectedUpper);

    const max = computeExpiresAt(999);
    expect(max.getTime() - Date.now()).toBeLessThanOrEqual(
      COLLECTION_LINK_MAX_TTL_DAYS * 86_400_000 + 1000,
    );
    expect(computeExpiresAt(0).getTime() - Date.now()).toBeGreaterThan(0);
    expect(computeExpiresAt(-5).getTime() - Date.now()).toBeGreaterThan(0);
    expect(computeExpiresAt(Number.NaN).getTime() - Date.now()).toBeGreaterThan(
      0,
    );
  });
});
