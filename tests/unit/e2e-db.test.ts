import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/lib/generated/prisma/client";
import {
  assertSafeE2eDatabaseEnv,
  cleanupLeftoverE2eData,
  cleanupMarkedE2eData,
  E2E_EMAIL_DOMAIN,
  E2E_MARKER,
  e2eEmail,
  e2eMarkerName,
  parsePostgresDatabaseIdentity,
} from "../helpers/e2e-db";

const APP_DB =
  "postgresql://jusscale:jusscale@localhost:5432/jusscale?schema=public";
const E2E_DB =
  "postgresql://jusscale:jusscale@localhost:5432/jusscale_e2e?schema=public";

const validEnv = {
  DATABASE_URL: APP_DB,
  DIRECT_URL: APP_DB,
  E2E_DATABASE_URL: E2E_DB,
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("tests/helpers/e2e-db", () => {
  it("rejeita E2E_DATABASE_URL ausente", () => {
    expect(() =>
      assertSafeE2eDatabaseEnv({
        ...validEnv,
        E2E_DATABASE_URL: "",
      }),
    ).toThrow(/E2E_DATABASE_URL é obrigatória/);
  });

  it("rejeita banco E2E igual ao DATABASE_URL ou DIRECT_URL da aplicação", () => {
    expect(() =>
      assertSafeE2eDatabaseEnv({
        ...validEnv,
        E2E_DATABASE_URL: APP_DB,
      }),
    ).toThrow(/mesmo banco da aplicação \(DATABASE_URL\)/);

    expect(() =>
      assertSafeE2eDatabaseEnv({
        ...validEnv,
        DATABASE_URL:
          "postgresql://jusscale:jusscale@localhost:5432/jusscale_outro?schema=public",
        DIRECT_URL:
          "postgresql://outro:segredo@LOCALHOST:5432/jusscale?schema=outro",
        E2E_DATABASE_URL: APP_DB,
      }),
    ).toThrow(/mesmo banco da aplicação \(DIRECT_URL\)/);
  });

  it("compara a identidade do banco ignorando credenciais, schema e query", () => {
    expect(
      parsePostgresDatabaseIdentity(
        "postgresql://user:pass@LOCALHOST:5432/jusscale?schema=public",
      ),
    ).toBe(
      parsePostgresDatabaseIdentity(
        "postgres://other:secret@localhost:5432/jusscale?sslmode=require",
      ),
    );
    expect(
      parsePostgresDatabaseIdentity(
        "postgresql://jusscale:jusscale@localhost/jusscale",
      ),
    ).toBe("localhost:5432/jusscale");
    expect(() =>
      parsePostgresDatabaseIdentity("mysql://localhost:3306/jusscale"),
    ).toThrow(/URL PostgreSQL válida/);
  });

  it("aceita banco dedicado e rejeita produção", () => {
    expect(assertSafeE2eDatabaseEnv(validEnv)).toBe(E2E_DB);

    expect(() =>
      assertSafeE2eDatabaseEnv({
        ...validEnv,
        VERCEL_ENV: "production",
      }),
    ).toThrow(/VERCEL_ENV=production/);
  });

  it("marca nomes e e-mails E2E de forma filtrável", () => {
    vi.stubEnv("E2E_RUN_ID", "Run 123/abc");

    expect(e2eMarkerName("  Escritório   Teste  ")).toBe(
      `${E2E_MARKER} Escritório Teste`,
    );
    const email = e2eEmail("Cliente Um");
    expect(email).toMatch(/^e2e-run123abc-cliente-um@e2e\.jusscale\.test$/);
    expect(email.endsWith(`@${E2E_EMAIL_DOMAIN}`)).toBe(true);
  });

  it("cleanup filtra somente organizações/usuários marcados e respeita a ordem das FKs", async () => {
    const calls: Array<{ model: string; where: unknown }> = [];
    const deleteMany = (model: string, count = 1) =>
      vi.fn(async (args: { where: unknown }) => {
        calls.push({ model, where: args.where });
        return { count };
      });

    const tx = {
      uploadedFile: { deleteMany: deleteMany("uploadedFile") },
      formResponse: { deleteMany: deleteMany("formResponse") },
      collectionLink: { deleteMany: deleteMany("collectionLink") },
      matter: { deleteMany: deleteMany("matter") },
      client: { deleteMany: deleteMany("client") },
      membership: { deleteMany: deleteMany("membership") },
      session: { deleteMany: deleteMany("session") },
      account: { deleteMany: deleteMany("account") },
      verification: { deleteMany: deleteMany("verification") },
      organization: { deleteMany: deleteMany("organization") },
      user: { deleteMany: deleteMany("user") },
    };

    const organizationFindMany = vi.fn(async () => [{ id: "org-e2e" }]);
    const userFindMany = vi.fn(async () => [
      { id: "user-e2e", email: `e2e-x@${E2E_EMAIL_DOMAIN}` },
    ]);
    const transaction = vi.fn(async (callback: (client: unknown) => unknown) =>
      callback(tx),
    );

    const prisma = {
      organization: { findMany: organizationFindMany },
      user: { findMany: userFindMany },
      $transaction: transaction,
    } as unknown as PrismaClient;

    const result = await cleanupMarkedE2eData(prisma);

    expect(organizationFindMany).toHaveBeenCalledWith({
      where: { name: { startsWith: `${E2E_MARKER} ` } },
      select: { id: true },
    });
    expect(userFindMany).toHaveBeenCalledWith({
      where: {
        email: {
          endsWith: `@${E2E_EMAIL_DOMAIN}`,
          mode: "insensitive",
        },
      },
      select: { id: true, email: true },
    });

    expect(calls.map((call) => call.model)).toEqual([
      "uploadedFile",
      "formResponse",
      "collectionLink",
      "matter",
      "client",
      "membership",
      "session",
      "account",
      "verification",
      "organization",
      "user",
    ]);
    expect(calls[0]?.where).toEqual({
      organizationId: { in: ["org-e2e"] },
    });
    expect(calls[5]?.where).toEqual({
      OR: [
        { organizationId: { in: ["org-e2e"] } },
        { userId: { in: ["user-e2e"] } },
      ],
    });
    expect(calls[8]?.where).toEqual({
      identifier: { in: [`e2e-x@${E2E_EMAIL_DOMAIN}`] },
    });
    expect(result.organizations).toBe(1);
    expect(result.users).toBe(1);
  });

  it("cleanup não executa deletes quando não há dados E2E marcados", async () => {
    const transaction = vi.fn();
    const prisma = {
      organization: { findMany: vi.fn(async () => []) },
      user: { findMany: vi.fn(async () => []) },
      $transaction: transaction,
    } as unknown as PrismaClient;

    const result = await cleanupMarkedE2eData(prisma);

    expect(transaction).not.toHaveBeenCalled();
    expect(result.organizations).toBe(0);
    expect(result.users).toBe(0);
  });

  it("cleanupLeftoverE2eData recusa execução sem variável ou contra o banco da aplicação", async () => {
    vi.stubEnv("DATABASE_URL", APP_DB);
    vi.stubEnv("DIRECT_URL", APP_DB);

    vi.stubEnv("E2E_DATABASE_URL", "");
    await expect(cleanupLeftoverE2eData()).rejects.toThrow(
      /E2E_DATABASE_URL é obrigatória/,
    );

    vi.stubEnv("E2E_DATABASE_URL", APP_DB);
    await expect(cleanupLeftoverE2eData()).rejects.toThrow(
      /mesmo banco da aplicação/,
    );
  });
});
