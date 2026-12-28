import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterEach, describe, expect, it } from "vitest";
import { env } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { prismaBase } from "@/lib/prisma";
import {
  hashRateLimitKey,
  PUBLIC_RATE_LIMIT_POLICIES,
  type PublicRateLimitScope,
} from "@/lib/rate-limit";
import { PublicRateLimitError } from "@/server/errors";
import {
  consumePublicActionRateLimit,
  consumePublicPageRateLimit,
  purgeExpiredRateLimitCounters,
} from "@/server/services/public-links";

const NOW = new Date("2099-12-21T12:00:30.500Z");
const WINDOW_START = new Date("2099-12-21T12:00:00.000Z");

const trackedKeyHashes = new Set<string>();
const ipSeed = crypto.getRandomValues(new Uint8Array(3));
let ipSequence = 0;

function uniqueIp(): string {
  ipSequence = (ipSequence + 1) % 256;
  return `100.${ipSeed[0]}.${ipSeed[1]}.${(ipSeed[2] + ipSequence) % 256}`;
}

function getSecret(): string {
  return env.RATE_LIMIT_SALT ?? env.BETTER_AUTH_SECRET;
}

function keyHashFor(
  ip: string,
  scope: PublicRateLimitScope,
  now: Date = NOW,
): string {
  return hashRateLimitKey({
    ip,
    scope,
    secret: getSecret(),
    now,
  });
}

function track(ip: string, scopes: PublicRateLimitScope[], now = NOW): void {
  for (const scope of scopes) {
    trackedKeyHashes.add(keyHashFor(ip, scope, now));
  }
}

async function counterFor(
  scope: PublicRateLimitScope,
  keyHash: string,
  windowStart: Date,
) {
  return prismaBase.rateLimitCounter.findUnique({
    where: {
      scope_keyHash_windowStart: {
        scope,
        keyHash,
        windowStart,
      },
    },
  });
}

afterEach(async () => {
  if (trackedKeyHashes.size > 0) {
    await prismaBase.rateLimitCounter.deleteMany({
      where: { keyHash: { in: [...trackedKeyHashes] } },
    });
    trackedKeyHashes.clear();
  }
});

describe("rate limit distribuído — Postgres real", () => {
  it("permite exatamente N ações e bloqueia a N+1 (off-by-one)", async () => {
    const ip = uniqueIp();
    const scope = "submit" as const;
    const limit = PUBLIC_RATE_LIMIT_POLICIES[scope].limit;
    track(ip, [scope]);

    for (let index = 0; index < limit; index += 1) {
      await expect(
        consumePublicActionRateLimit(scope, ip, NOW),
      ).resolves.toBeUndefined();
    }

    const blocked = await consumePublicActionRateLimit(scope, ip, NOW).catch(
      (error: unknown) => error,
    );

    expect(blocked).toBeInstanceOf(PublicRateLimitError);
    expect((blocked as PublicRateLimitError).code).toBe("RATE_LIMITED");
    expect((blocked as PublicRateLimitError).retryAfterSeconds).toBe(30);

    const row = await counterFor(scope, keyHashFor(ip, scope), WINDOW_START);
    expect(row?.count).toBe(limit + 1);
  }, 20_000);

  it("permite 30 leituras de página e bloqueia a 31ª", async () => {
    const ip = uniqueIp();
    track(ip, ["token_read"]);

    for (let index = 0; index < 30; index += 1) {
      await expect(consumePublicPageRateLimit(ip, NOW)).resolves.toEqual({
        allowed: true,
        retryAfterSeconds: 0,
      });
    }

    await expect(consumePublicPageRateLimit(ip, NOW)).resolves.toEqual({
      allowed: false,
      retryAfterSeconds: 30,
    });
  }, 20_000);

  it("bloqueia durante a janela e libera quando ela expira", async () => {
    const ip = uniqueIp();
    const scope = "submit" as const;
    const limit = PUBLIC_RATE_LIMIT_POLICIES[scope].limit;
    const nextWindow = new Date("2099-12-21T12:01:00.000Z");
    track(ip, [scope], NOW);

    for (let index = 0; index < limit; index += 1) {
      await consumePublicActionRateLimit(scope, ip, NOW);
    }

    await expect(
      consumePublicActionRateLimit(
        scope,
        ip,
        new Date("2099-12-21T12:00:59.999Z"),
      ),
    ).rejects.toBeInstanceOf(PublicRateLimitError);

    const firstWindow = await counterFor(
      scope,
      keyHashFor(ip, scope),
      WINDOW_START,
    );
    expect(firstWindow?.count).toBe(limit + 1);

    await expect(
      consumePublicActionRateLimit(scope, ip, nextWindow),
    ).resolves.toBeUndefined();

    const secondWindow = await counterFor(
      scope,
      keyHashFor(ip, scope),
      nextWindow,
    );
    expect(secondWindow?.count).toBe(1);
    // O primeiro hit da janela nova também executa o expurgo oportunista.
    expect(
      await counterFor(scope, keyHashFor(ip, scope), WINDOW_START),
    ).toBeNull();
  }, 20_000);

  it("não interfere entre IPs e escopos distintos", async () => {
    const ipA = uniqueIp();
    const ipB = uniqueIp();
    const limit = PUBLIC_RATE_LIMIT_POLICIES.submit.limit;
    track(ipA, ["submit", "upload_start"]);
    track(ipB, ["submit"]);

    for (let index = 0; index < limit; index += 1) {
      await consumePublicActionRateLimit("submit", ipA, NOW);
    }

    await expect(
      consumePublicActionRateLimit("submit", ipA, NOW),
    ).rejects.toBeInstanceOf(PublicRateLimitError);

    await expect(
      consumePublicActionRateLimit("submit", ipB, NOW),
    ).resolves.toBeUndefined();

    await expect(
      consumePublicActionRateLimit("upload_start", ipA, NOW),
    ).resolves.toBeUndefined();

    await expect(consumePublicPageRateLimit(ipA, NOW)).resolves.toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
  }, 20_000);

  it("chamadas concorrentes não ultrapassam o limite", async () => {
    const ip = uniqueIp();
    const scope = "submit" as const;
    const limit = PUBLIC_RATE_LIMIT_POLICIES[scope].limit;
    const total = 20;
    track(ip, [scope]);

    const outcomes = await Promise.all(
      Array.from({ length: total }, () =>
        consumePublicActionRateLimit(scope, ip, NOW).then(
          () => "allowed" as const,
          (error: unknown) => error,
        ),
      ),
    );

    const allowed = outcomes.filter((outcome) => outcome === "allowed");
    const rejected = outcomes.filter(
      (outcome) => outcome instanceof PublicRateLimitError,
    );

    expect(allowed).toHaveLength(limit);
    expect(rejected).toHaveLength(total - limit);

    const row = await counterFor(scope, keyHashFor(ip, scope), WINDOW_START);
    expect(row?.count).toBe(total);
  }, 20_000);

  it("compartilha o contador entre conexões independentes (múltiplas instâncias)", async () => {
    const ip = uniqueIp();
    const scope = "submit" as const;
    const limit = PUBLIC_RATE_LIMIT_POLICIES[scope].limit;
    track(ip, [scope]);

    // Simula outra instância da aplicação: cliente Prisma/conexão próprios,
    // sem compartilhar memória com o singleton usado pelo serviço.
    const otherInstance = new PrismaClient({
      adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
    });

    try {
      await consumePublicActionRateLimit(scope, ip, NOW);

      const keyHash = keyHashFor(ip, scope);
      await otherInstance.rateLimitCounter.update({
        where: {
          scope_keyHash_windowStart: {
            scope,
            keyHash,
            windowStart: WINDOW_START,
          },
        },
        data: { count: limit },
      });

      // O serviço na "instância A" enxerga o contador atualizado pela
      // "instância B" no Postgres e bloqueia a próxima ação.
      await expect(
        consumePublicActionRateLimit(scope, ip, NOW),
      ).rejects.toBeInstanceOf(PublicRateLimitError);

      const row = await counterFor(scope, keyHash, WINDOW_START);
      expect(row?.count).toBe(limit + 1);
    } finally {
      await otherInstance.$disconnect();
    }
  }, 20_000);

  it("não persiste o IP em claro na tabela de contadores", async () => {
    const ip = uniqueIp();
    const scope = "submit" as const;
    track(ip, [scope]);

    await consumePublicActionRateLimit(scope, ip, NOW);

    const expectedKeyHash = keyHashFor(ip, scope);
    const row = await counterFor(scope, expectedKeyHash, WINDOW_START);

    expect(row).not.toBeNull();
    expect(row?.keyHash).toBe(expectedKeyHash);
    expect(row?.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(ip);
    expect(Object.keys(row ?? {})).not.toContain("ip");
  }, 20_000);

  it("expurgo remove janelas antigas e preserva as ativas", async () => {
    const expiredKeyHash = randomBytes(32).toString("hex");
    const activeKeyHash = randomBytes(32).toString("hex");
    trackedKeyHashes.add(expiredKeyHash);
    trackedKeyHashes.add(activeKeyHash);

    // Datas futuras relativas aos demais testes (2099-12-21) para que o expurgo
    // oportunista executado em paralelo por outros arquivos não remova a linha
    // expirada antes do expurgo explícito deste teste.
    const expiredWindowStart = new Date("2099-12-22T00:00:00.000Z");
    const activeWindowStart = new Date("2099-12-23T12:00:00.000Z");

    await prismaBase.rateLimitCounter.createMany({
      data: [
        {
          scope: "token_read",
          keyHash: expiredKeyHash,
          windowStart: expiredWindowStart,
          count: 5,
          expiresAt: new Date("2099-12-22T00:01:00.000Z"),
        },
        {
          scope: "token_read",
          keyHash: activeKeyHash,
          windowStart: activeWindowStart,
          count: 5,
          expiresAt: new Date("2099-12-23T12:01:00.000Z"),
        },
      ],
    });

    const result = await purgeExpiredRateLimitCounters(
      new Date("2099-12-22T12:00:00.000Z"),
    );

    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(
      await counterFor("token_read", expiredKeyHash, expiredWindowStart),
    ).toBeNull();
    expect(
      await counterFor("token_read", activeKeyHash, activeWindowStart),
    ).not.toBeNull();
  }, 20_000);
});
