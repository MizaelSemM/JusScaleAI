import { createHmac } from "node:crypto";
import { isIP } from "node:net";

/**
 * Rate limit da superfície pública de coleta.
 *
 * O IP do cliente nunca é persistido em claro: a chave gravada no banco é
 * HMAC-SHA256(IP normalizado) com um sal rotativo derivado de RATE_LIMIT_SALT
 * (ou BETTER_AUTH_SECRET quando o sal dedicado não está configurado).
 * Este módulo é puro/testável e não conhece Prisma, HTTP ou env.
 */

export const PUBLIC_RATE_LIMIT_SCOPES = [
  "token_read",
  "token_invalid",
  "upload_start",
  "upload_confirm",
  "submit",
] as const;

export type PublicRateLimitScope = (typeof PUBLIC_RATE_LIMIT_SCOPES)[number];

export type RateLimitPolicy = {
  /** Máximo de eventos permitidos por janela. */
  limit: number;
  /** Tamanho da janela fixa alinhada ao epoch. */
  windowMs: number;
  /** Atraso progressivo opcional para tentativas inválidas. */
  baseDelayMs?: number;
  maxDelayMs?: number;
};

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_SALT_ROTATION_MS = 24 * 60 * 60 * 1000;

export const PUBLIC_RATE_LIMIT_POLICIES: Record<
  PublicRateLimitScope,
  RateLimitPolicy
> = {
  // Renderização de /c/[token] (server actions são contadas pelos escopos próprios).
  token_read: { limit: 30, windowMs: RATE_LIMIT_WINDOW_MS },
  // Tentativas de resolver token inexistente/expirado/revogado etc.
  token_invalid: {
    limit: 10,
    windowMs: RATE_LIMIT_WINDOW_MS,
    baseDelayMs: 100,
    maxDelayMs: 500,
  },
  upload_start: { limit: 20, windowMs: RATE_LIMIT_WINDOW_MS },
  upload_confirm: { limit: 30, windowMs: RATE_LIMIT_WINDOW_MS },
  submit: { limit: 10, windowMs: RATE_LIMIT_WINDOW_MS },
};

const UNKNOWN_IP = "unknown";
const MAX_IP_INPUT_LENGTH = 256;
const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isValidIpv4(value: string): boolean {
  const match = IPV4_PATTERN.exec(value);

  if (!match) {
    return false;
  }

  return match.slice(1).every((part) => {
    const number = Number(part);
    return Number.isInteger(number) && number >= 0 && number <= 255;
  });
}

function normalizeSingleIp(raw: string | null | undefined): string {
  if (typeof raw !== "string") {
    return UNKNOWN_IP;
  }

  let value = raw.trim().replace(/^"|"$/g, "");

  if (!value || value.length > MAX_IP_INPUT_LENGTH) {
    return UNKNOWN_IP;
  }

  // IPv6 entre colchetes, possivelmente com porta: [2001:db8::1]:443
  if (value.startsWith("[")) {
    const closing = value.indexOf("]");
    if (closing <= 0) {
      return UNKNOWN_IP;
    }
    value = value.slice(1, closing);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(value)) {
    // IPv4 com porta (raro em XFF, mas comum em logs de proxy).
    value = value.slice(0, value.indexOf(":"));
  }

  // IPv4 mapeado em IPv6: ::ffff:192.0.2.10
  const mappedV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(value);
  if (mappedV4?.[1] && isValidIpv4(mappedV4[1])) {
    return mappedV4[1];
  }

  if (isValidIpv4(value)) {
    return value;
  }

  if (isIP(value) === 6) {
    return value.toLowerCase();
  }

  return UNKNOWN_IP;
}

/**
 * Extrai o IP confiável do request. Em produção na Vercel
 * `x-vercel-forwarded-for` é escrito pela borda; atrás de outro proxy
 * confiável, `x-real-ip`/`x-forwarded-for` são sobrescritos por ele. Valores
 * que não sejam IP válido viram "unknown" para não criar chaves arbitrárias.
 */
export function extractClientIp(headers: {
  get(name: string): string | null;
}): string {
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0];
    const normalized = normalizeSingleIp(first);
    if (normalized !== UNKNOWN_IP) {
      return normalized;
    }
  }

  const realIp = headers.get("x-real-ip");
  if (realIp) {
    const normalized = normalizeSingleIp(realIp);
    if (normalized !== UNKNOWN_IP) {
      return normalized;
    }
  }

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0];
    const normalized = normalizeSingleIp(first);
    if (normalized !== UNKNOWN_IP) {
      return normalized;
    }
  }

  return UNKNOWN_IP;
}

export function normalizeClientIp(raw: string | null | undefined): string {
  if (typeof raw !== "string") {
    return UNKNOWN_IP;
  }

  // Aceita listas no formato XFF por conveniência de chamadas internas.
  const first = raw.split(",")[0];
  return normalizeSingleIp(first);
}

export function getRateLimitRotationPeriod(
  now: Date,
  rotationMs: number = RATE_LIMIT_SALT_ROTATION_MS,
): number {
  return Math.floor(now.getTime() / rotationMs);
}

/**
 * Sal rotativo derivado do segredo: muda a cada 24h, de forma que hashes de
 * janelas antigas não podem ser correlacionados com os novos.
 */
export function deriveRotatingSalt(secret: string, now: Date): string {
  const period = getRateLimitRotationPeriod(now);
  return createHmac("sha256", secret)
    .update(`jusscale:rate-limit:salt:v1:${period}`)
    .digest("hex");
}

export function hashRateLimitKey(input: {
  ip: string | null | undefined;
  scope: PublicRateLimitScope;
  secret: string;
  now: Date;
}): string {
  const normalizedIp = normalizeClientIp(input.ip);
  const salt = deriveRotatingSalt(input.secret, input.now);
  return createHmac("sha256", Buffer.from(salt, "hex"))
    .update(`${input.scope}:${normalizedIp}`)
    .digest("hex");
}

export function getRateLimitWindow(
  now: Date,
  windowMs: number = RATE_LIMIT_WINDOW_MS,
): { windowStart: Date; windowEnd: Date; expiresAt: Date } {
  const safeWindowMs = Math.max(1, Math.floor(windowMs));
  const startMs = Math.floor(now.getTime() / safeWindowMs) * safeWindowMs;
  const endMs = startMs + safeWindowMs;

  return {
    windowStart: new Date(startMs),
    windowEnd: new Date(endMs),
    expiresAt: new Date(endMs),
  };
}

export function computeRetryAfterSeconds(windowEnd: Date, now: Date): number {
  return Math.max(1, Math.ceil((windowEnd.getTime() - now.getTime()) / 1000));
}

export function computeProgressiveDelayMs(
  scope: PublicRateLimitScope,
  count: number,
): number {
  const policy = PUBLIC_RATE_LIMIT_POLICIES[scope];
  const base = policy.baseDelayMs ?? 0;
  const max = policy.maxDelayMs ?? base;

  if (base <= 0 || count <= 1) {
    return 0;
  }

  return Math.min(max, base * 2 ** (count - 2));
}

export type RateLimitDecision = {
  allowed: boolean;
  retryAfterSeconds: number;
  delayMs: number;
  count: number;
};

export function evaluateRateLimit(input: {
  scope: PublicRateLimitScope;
  count: number;
  now: Date;
}): RateLimitDecision {
  const policy = PUBLIC_RATE_LIMIT_POLICIES[input.scope];
  const window = getRateLimitWindow(input.now, policy.windowMs);
  const allowed = input.count <= policy.limit;

  return {
    allowed,
    retryAfterSeconds: allowed
      ? 0
      : computeRetryAfterSeconds(window.windowEnd, input.now),
    delayMs: allowed ? computeProgressiveDelayMs(input.scope, input.count) : 0,
    count: input.count,
  };
}
