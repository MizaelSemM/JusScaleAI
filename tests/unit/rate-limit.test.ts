import { describe, expect, it } from "vitest";
import {
  computeProgressiveDelayMs,
  computeRetryAfterSeconds,
  deriveRotatingSalt,
  evaluateRateLimit,
  extractClientIp,
  getRateLimitRotationPeriod,
  getRateLimitWindow,
  hashRateLimitKey,
  normalizeClientIp,
  PUBLIC_RATE_LIMIT_POLICIES,
  PUBLIC_RATE_LIMIT_SCOPES,
  RATE_LIMIT_SALT_ROTATION_MS,
  RATE_LIMIT_WINDOW_MS,
} from "@/lib/rate-limit";

const SECRET = "segredo-de-teste-com-mais-de-32-caracteres";
const NOW = new Date("2026-12-21T12:00:30.500Z");

function headerBag(values: Record<string, string>): {
  get(name: string): string | null;
} {
  const lower = new Map(
    Object.entries(values).map(([key, value]) => [key.toLowerCase(), value]),
  );

  return {
    get: (name) => lower.get(name.toLowerCase()) ?? null,
  };
}

describe("lib/rate-limit — políticas e janelas", () => {
  it("define os escopos e limites documentados da tarefa 009", () => {
    expect(PUBLIC_RATE_LIMIT_SCOPES).toEqual([
      "token_read",
      "token_invalid",
      "upload_start",
      "upload_confirm",
      "submit",
    ]);
    expect(RATE_LIMIT_WINDOW_MS).toBe(60_000);
    expect(PUBLIC_RATE_LIMIT_POLICIES.token_read).toEqual({
      limit: 30,
      windowMs: 60_000,
    });
    expect(PUBLIC_RATE_LIMIT_POLICIES.token_invalid).toEqual({
      limit: 10,
      windowMs: 60_000,
      baseDelayMs: 100,
      maxDelayMs: 500,
    });
    expect(PUBLIC_RATE_LIMIT_POLICIES.upload_start.limit).toBe(20);
    expect(PUBLIC_RATE_LIMIT_POLICIES.upload_confirm.limit).toBe(30);
    expect(PUBLIC_RATE_LIMIT_POLICIES.submit.limit).toBe(10);
  });

  it("gera janela fixa alinhada ao epoch", () => {
    const window = getRateLimitWindow(NOW, 60_000);

    expect(window.windowStart.toISOString()).toBe("2026-12-21T12:00:00.000Z");
    expect(window.windowEnd.toISOString()).toBe("2026-12-21T12:01:00.000Z");
    expect(window.expiresAt.toISOString()).toBe("2026-12-21T12:01:00.000Z");

    const next = getRateLimitWindow(
      new Date("2026-12-21T12:01:00.000Z"),
      60_000,
    );
    expect(next.windowStart.toISOString()).toBe("2026-12-21T12:01:00.000Z");
  });

  it("calcula Retry-After arredondando para cima com mínimo de 1s", () => {
    const windowEnd = new Date("2026-12-21T12:01:00.000Z");
    expect(computeRetryAfterSeconds(windowEnd, NOW)).toBe(30);
    expect(
      computeRetryAfterSeconds(windowEnd, new Date("2026-12-21T12:00:29.001Z")),
    ).toBe(31);
    expect(
      computeRetryAfterSeconds(windowEnd, new Date("2026-12-21T12:01:00.000Z")),
    ).toBe(1);
    expect(
      computeRetryAfterSeconds(windowEnd, new Date("2026-12-21T12:02:00.000Z")),
    ).toBe(1);
  });

  it("aplica atraso progressivo apenas ao escopo token_invalid, com teto", () => {
    expect(computeProgressiveDelayMs("token_invalid", 0)).toBe(0);
    expect(computeProgressiveDelayMs("token_invalid", 1)).toBe(0);
    expect(computeProgressiveDelayMs("token_invalid", 2)).toBe(100);
    expect(computeProgressiveDelayMs("token_invalid", 3)).toBe(200);
    expect(computeProgressiveDelayMs("token_invalid", 4)).toBe(400);
    expect(computeProgressiveDelayMs("token_invalid", 5)).toBe(500);
    expect(computeProgressiveDelayMs("token_invalid", 10)).toBe(500);
    expect(computeProgressiveDelayMs("submit", 10)).toBe(0);
    expect(computeProgressiveDelayMs("token_read", 30)).toBe(0);
  });
});

describe("lib/rate-limit — extração e normalização de IP", () => {
  it("prioriza x-vercel-forwarded-for, depois x-real-ip, depois x-forwarded-for", () => {
    expect(
      extractClientIp(
        headerBag({
          "x-vercel-forwarded-for": "203.0.113.5, 10.0.0.2",
          "x-real-ip": "198.51.100.9",
          "x-forwarded-for": "192.0.2.1",
        }),
      ),
    ).toBe("203.0.113.5");

    expect(
      extractClientIp(
        headerBag({
          "x-real-ip": "198.51.100.9",
          "x-forwarded-for": "192.0.2.1",
        }),
      ),
    ).toBe("198.51.100.9");

    expect(
      extractClientIp(headerBag({ "x-forwarded-for": "192.0.2.1, 10.0.0.1" })),
    ).toBe("192.0.2.1");
  });

  it("ignora cabeçalho inválido e cai para o próximo candidato", () => {
    expect(
      extractClientIp(
        headerBag({
          "x-vercel-forwarded-for": "não-é-ip",
          "x-real-ip": "198.51.100.9",
        }),
      ),
    ).toBe("198.51.100.9");

    expect(extractClientIp(headerBag({}))).toBe("unknown");
    expect(extractClientIp(headerBag({ "x-forwarded-for": "   " }))).toBe(
      "unknown",
    );
  });

  it("normaliza porta, colchetes, IPv4 mapeado, IPv6 e prefixo XFF", () => {
    expect(normalizeClientIp("203.0.113.10")).toBe("203.0.113.10");
    expect(normalizeClientIp(' "203.0.113.10" ')).toBe("203.0.113.10");
    expect(normalizeClientIp("203.0.113.10:4567")).toBe("203.0.113.10");
    expect(normalizeClientIp("::ffff:192.0.2.10")).toBe("192.0.2.10");
    expect(normalizeClientIp("[2001:DB8::1]:443")).toBe("2001:db8::1");
    expect(normalizeClientIp("2001:DB8::1")).toBe("2001:db8::1");
    expect(normalizeClientIp("198.51.100.7, 10.0.0.1")).toBe("198.51.100.7");
  });

  it("converte valores inválidos, vazios ou longos em unknown", () => {
    expect(normalizeClientIp(null)).toBe("unknown");
    expect(normalizeClientIp(undefined)).toBe("unknown");
    expect(normalizeClientIp("")).toBe("unknown");
    expect(normalizeClientIp("203.0.113.999")).toBe("unknown");
    expect(normalizeClientIp("999.1.1.1")).toBe("unknown");
    expect(normalizeClientIp("1.2.3")).toBe("unknown");
    expect(normalizeClientIp("example.com")).toBe("unknown");
    expect(normalizeClientIp("1".repeat(300))).toBe("unknown");
    expect(normalizeClientIp("[2001:db8::1")).toBe("unknown");
  });
});

describe("lib/rate-limit — HMAC e sal rotativo", () => {
  it("deriva sal rotativo diário determinístico", () => {
    expect(getRateLimitRotationPeriod(NOW)).toBe(
      Math.floor(NOW.getTime() / RATE_LIMIT_SALT_ROTATION_MS),
    );

    const first = deriveRotatingSalt(SECRET, NOW);
    const samePeriod = deriveRotatingSalt(
      SECRET,
      new Date("2026-12-21T23:59:59.000Z"),
    );
    const nextPeriod = deriveRotatingSalt(
      SECRET,
      new Date(NOW.getTime() + 86_400_000),
    );

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(samePeriod).toBe(first);
    expect(nextPeriod).not.toBe(first);
    expect(first).not.toBe(SECRET);
  });

  it("gera chave HMAC estável por IP/escopo/dia e sem IP em claro", () => {
    const key = hashRateLimitKey({
      ip: "198.51.100.25",
      scope: "token_read",
      secret: SECRET,
      now: NOW,
    });
    const same = hashRateLimitKey({
      ip: "198.51.100.25, 10.0.0.1",
      scope: "token_read",
      secret: SECRET,
      now: NOW,
    });
    const otherIp = hashRateLimitKey({
      ip: "198.51.100.26",
      scope: "token_read",
      secret: SECRET,
      now: NOW,
    });
    const otherScope = hashRateLimitKey({
      ip: "198.51.100.25",
      scope: "submit",
      secret: SECRET,
      now: NOW,
    });
    const otherSecret = hashRateLimitKey({
      ip: "198.51.100.25",
      scope: "token_read",
      secret: `${SECRET}-outro`,
      now: NOW,
    });
    const nextDay = hashRateLimitKey({
      ip: "198.51.100.25",
      scope: "token_read",
      secret: SECRET,
      now: new Date(NOW.getTime() + 86_400_000),
    });

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("198.51.100.25");
    expect(same).toBe(key);
    expect(otherIp).not.toBe(key);
    expect(otherScope).not.toBe(key);
    expect(otherSecret).not.toBe(key);
    expect(nextDay).not.toBe(key);
  });

  it("trata IP ausente e inválido como a mesma chave unknown", () => {
    const missing = hashRateLimitKey({
      ip: null,
      scope: "token_invalid",
      secret: SECRET,
      now: NOW,
    });
    const invalid = hashRateLimitKey({
      ip: "não-é-ip",
      scope: "token_invalid",
      secret: SECRET,
      now: NOW,
    });

    expect(invalid).toBe(missing);
  });
});

describe("lib/rate-limit — decisão", () => {
  it("permite até o limite e bloqueia o excedente com Retry-After", () => {
    expect(
      evaluateRateLimit({ scope: "token_read", count: 30, now: NOW }),
    ).toEqual({ allowed: true, retryAfterSeconds: 0, delayMs: 0, count: 30 });

    expect(
      evaluateRateLimit({ scope: "token_read", count: 31, now: NOW }),
    ).toEqual({
      allowed: false,
      retryAfterSeconds: 30,
      delayMs: 0,
      count: 31,
    });
  });

  it("retorna atraso progressivo enquanto tentativas inválidas ainda são permitidas", () => {
    expect(
      evaluateRateLimit({ scope: "token_invalid", count: 1, now: NOW }),
    ).toEqual({ allowed: true, retryAfterSeconds: 0, delayMs: 0, count: 1 });

    expect(
      evaluateRateLimit({ scope: "token_invalid", count: 4, now: NOW }),
    ).toEqual({ allowed: true, retryAfterSeconds: 0, delayMs: 400, count: 4 });

    expect(
      evaluateRateLimit({ scope: "token_invalid", count: 10, now: NOW }),
    ).toEqual({ allowed: true, retryAfterSeconds: 0, delayMs: 500, count: 10 });

    expect(
      evaluateRateLimit({ scope: "token_invalid", count: 11, now: NOW }),
    ).toEqual({
      allowed: false,
      retryAfterSeconds: 30,
      delayMs: 0,
      count: 11,
    });
  });

  it("bloqueia escopos de ação acima do respectivo limite", () => {
    const scopes = [
      ["upload_start", 20],
      ["upload_confirm", 30],
      ["submit", 10],
    ] as const;

    for (const [scope, limit] of scopes) {
      expect(evaluateRateLimit({ scope, count: limit, now: NOW }).allowed).toBe(
        true,
      );
      expect(
        evaluateRateLimit({ scope, count: limit + 1, now: NOW }).allowed,
      ).toBe(false);
    }
  });
});
