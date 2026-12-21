import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const TOKEN_BYTES = 32;
const STATUS_ACTIVE = "ATIVO";
const STATUS_REVOKED = "REVOGADO";

/**
 * Gera um token aleatório de 32 bytes codificado em base64url (sem preenchimento).
 * O token completo só deve ser exibido ao advogado uma vez, na criação.
 */
export function generateCollectionToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/**
 * Calcula o hash SHA-256 de um token. No banco guarda-se APENAS o hash;
 * nunca o token em claro.
 */
export function hashCollectionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Compara um token em claro com um hash armazenado em tempo constante,
 * evitando ataques de timing. Retorna false para entradas inválidas.
 */
export function verifyCollectionToken(
  token: string | null | undefined,
  tokenHash: string | null | undefined,
): boolean {
  if (!token || typeof token !== "string" || !tokenHash) {
    return false;
  }

  const hash = createHash("sha256").update(token).digest("hex");
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(tokenHash, "hex");

  if (a.length !== b.length) {
    return false;
  }

  return timingSafeEqual(a, b);
}

export type CollectionLinkStatus = "ATIVO" | "EXPIRADO" | "REVOGADO";

export type CollectionLinkState = {
  status: CollectionLinkStatus;
  expired: boolean;
  revoked: boolean;
  active: boolean;
};

/**
 * Calcula o estado de um link a partir de seus campos. Não acessa banco.
 * Um link está ativo somente quando status === ATIVO e não expirou.
 */
export function computeCollectionLinkState(input: {
  status?: CollectionLinkStatus | null;
  expiresAt?: Date | null;
  revokedAt?: Date | null;
}): CollectionLinkState {
  const status = input.status ?? STATUS_ACTIVE;
  const now = new Date();
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  const revokedAt = input.revokedAt ? new Date(input.revokedAt) : null;

  const expired =
    status === STATUS_REVOKED ||
    (expiresAt !== null && expiresAt.getTime() <= now.getTime());
  const revoked = status === STATUS_REVOKED || revokedAt !== null;
  const active = !expired && !revoked && status === STATUS_ACTIVE;

  return {
    status: expired && status === STATUS_ACTIVE ? STATUS_ACTIVE : status,
    expired,
    revoked,
    active,
  };
}

/**
 * Verifica se um link está expirado com base apenas em expiresAt.
 */
export function isCollectionLinkExpired(
  expiresAt: Date | null | undefined,
): boolean {
  if (!expiresAt) {
    return false;
  }

  return new Date(expiresAt).getTime() <= new Date().getTime();
}

/**
 * Limites de validade de um link público.
 */
export const COLLECTION_LINK_DEFAULT_TTL_DAYS = 7;
export const COLLECTION_LINK_MAX_TTL_DAYS = 30;

export function computeExpiresAt(days?: number | null): Date {
  const ttl = days ?? COLLECTION_LINK_DEFAULT_TTL_DAYS;
  const clamped = Math.min(
    Math.max(Number.isInteger(ttl) ? ttl : 0, 1),
    COLLECTION_LINK_MAX_TTL_DAYS,
  );
  const expiresAt = new Date();
  expiresAt.setUTCDate(expiresAt.getUTCDate() + clamped);
  return expiresAt;
}

export { STATUS_ACTIVE, STATUS_REVOKED };
