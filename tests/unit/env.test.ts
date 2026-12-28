import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const validEnv = {
  DATABASE_URL:
    "postgresql://jusscale:jusscale@localhost:5432/jusscale?schema=public",
  DIRECT_URL:
    "postgresql://jusscale:jusscale@localhost:5432/jusscale?schema=public",
  E2E_DATABASE_URL: "",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  RESEND_API_KEY: "",
  RATE_LIMIT_SALT: "",
  E2E_FILE_STORAGE: "",
  E2E_FILE_STORAGE_DIR: "",
  VERCEL_ENV: "",
};

function stubEnv(values: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(values)) {
    vi.stubEnv(key, value);
  }
}

describe("lib/env", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("aceita RESEND_API_KEY vazia em desenvolvimento", async () => {
    stubEnv({ ...validEnv, NODE_ENV: "development" });

    const { env } = await import("@/lib/env");

    expect(env.NODE_ENV).toBe("development");
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it("exige RESEND_API_KEY em produção", async () => {
    stubEnv({ ...validEnv, NODE_ENV: "production" });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("permite build de produção sem RESEND_API_KEY (validação ocorre no runtime)", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-build",
    });

    const { env } = await import("@/lib/env");

    expect(env.NODE_ENV).toBe("production");
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it("aceita storage S3 ausente com região padrão e sem segredos", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      STORAGE_S3_ENDPOINT: "",
      STORAGE_S3_REGION: "",
      STORAGE_S3_BUCKET: "",
      STORAGE_S3_ACCESS_KEY_ID: "",
      STORAGE_S3_SECRET_ACCESS_KEY: "",
    });

    const { env } = await import("@/lib/env");

    expect(env.STORAGE_S3_ENDPOINT).toBeUndefined();
    expect(env.STORAGE_S3_BUCKET).toBeUndefined();
    expect(env.STORAGE_S3_ACCESS_KEY_ID).toBeUndefined();
    expect(env.STORAGE_S3_SECRET_ACCESS_KEY).toBeUndefined();
    expect(env.STORAGE_S3_REGION).toBe("us-east-1");
  });

  it("aceita configuração S3 completa e rejeita endpoint inválido", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      STORAGE_S3_ENDPOINT: "https://projeto.supabase.co/storage/v1/s3",
      STORAGE_S3_REGION: "sa-east-1",
      STORAGE_S3_BUCKET: "jusscale-private",
      STORAGE_S3_ACCESS_KEY_ID: "AKID",
      STORAGE_S3_SECRET_ACCESS_KEY: "segredo",
    });

    const { env } = await import("@/lib/env");
    expect(env.STORAGE_S3_ENDPOINT).toBe(
      "https://projeto.supabase.co/storage/v1/s3",
    );
    expect(env.STORAGE_S3_REGION).toBe("sa-east-1");
    expect(env.STORAGE_S3_BUCKET).toBe("jusscale-private");

    vi.resetModules();
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      STORAGE_S3_ENDPOINT: "ftp://storage.exemplo.com",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("exige storage S3 completo em runtime de produção (fora do build e do E2E local)", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test",
      STORAGE_S3_ENDPOINT: "",
      STORAGE_S3_REGION: "",
      STORAGE_S3_BUCKET: "",
      STORAGE_S3_ACCESS_KEY_ID: "",
      STORAGE_S3_SECRET_ACCESS_KEY: "",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );

    vi.resetModules();
    stubEnv({
      ...validEnv,
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test",
      STORAGE_S3_ENDPOINT: "https://projeto.supabase.co/storage/v1/s3",
      STORAGE_S3_REGION: "sa-east-1",
      STORAGE_S3_BUCKET: "jusscale-private",
      STORAGE_S3_ACCESS_KEY_ID: "AKID",
      STORAGE_S3_SECRET_ACCESS_KEY: "segredo",
    });
    const { env } = await import("@/lib/env");
    expect(env.STORAGE_S3_BUCKET).toBe("jusscale-private");
  });

  it("rejeita configuração de storage S3 parcial", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      STORAGE_S3_ENDPOINT: "https://storage.exemplo.com",
      STORAGE_S3_REGION: "",
      STORAGE_S3_BUCKET: "",
      STORAGE_S3_ACCESS_KEY_ID: "",
      STORAGE_S3_SECRET_ACCESS_KEY: "",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("aceita E2E_DATABASE_URL ausente/vazia ou URL PostgreSQL válida", async () => {
    stubEnv({ ...validEnv, NODE_ENV: "test", E2E_DATABASE_URL: "" });
    const withoutE2e = await import("@/lib/env");
    expect(withoutE2e.env.E2E_DATABASE_URL).toBeUndefined();

    vi.resetModules();
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      E2E_DATABASE_URL:
        "postgresql://jusscale:jusscale@localhost:5432/jusscale_e2e?schema=public",
    });
    const withE2e = await import("@/lib/env");
    expect(withE2e.env.E2E_DATABASE_URL).toBe(
      "postgresql://jusscale:jusscale@localhost:5432/jusscale_e2e?schema=public",
    );
  });

  it("rejeita E2E_DATABASE_URL que não seja PostgreSQL", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      E2E_DATABASE_URL: "mysql://localhost:3306/jusscale_e2e",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("rejeita URL de banco que não seja PostgreSQL", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      DATABASE_URL: "mysql://localhost:3306/jusscale",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("rejeita segredo curto do Better Auth", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      BETTER_AUTH_SECRET: "curto",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("aceita RATE_LIMIT_SALT ausente/vazia ou com ao menos 32 caracteres", async () => {
    stubEnv({ ...validEnv, NODE_ENV: "test" });
    const withoutSalt = await import("@/lib/env");
    expect(withoutSalt.env.RATE_LIMIT_SALT).toBeUndefined();

    vi.resetModules();
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      RATE_LIMIT_SALT: "  sal-de-rate-limit-com-mais-de-32-caracteres  ",
    });
    const { env } = await import("@/lib/env");
    expect(env.RATE_LIMIT_SALT).toBe(
      "sal-de-rate-limit-com-mais-de-32-caracteres",
    );
  });

  it("rejeita RATE_LIMIT_SALT curta", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      RATE_LIMIT_SALT: "curta",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("aceita storage local de E2E completo fora de produção", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "development",
      E2E_FILE_STORAGE: "1",
      E2E_FILE_STORAGE_DIR: "/tmp/opencode/jusscale-e2e",
      VERCEL_ENV: "development",
    });

    const { env } = await import("@/lib/env");
    expect(env.E2E_FILE_STORAGE).toBe("1");
    expect(env.E2E_FILE_STORAGE_DIR).toBe("/tmp/opencode/jusscale-e2e");
  });

  it("exige E2E_FILE_STORAGE_DIR quando E2E_FILE_STORAGE=1", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "development",
      E2E_FILE_STORAGE: "1",
      E2E_FILE_STORAGE_DIR: "",
      VERCEL_ENV: "development",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("rejeita E2E_FILE_STORAGE=1 em produção da Vercel", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "production",
      RESEND_API_KEY: "re_test",
      E2E_FILE_STORAGE: "1",
      E2E_FILE_STORAGE_DIR: "/tmp/opencode/jusscale-e2e",
      VERCEL_ENV: "production",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });

  it("rejeita valor inválido de E2E_FILE_STORAGE", async () => {
    stubEnv({
      ...validEnv,
      NODE_ENV: "test",
      E2E_FILE_STORAGE: "true",
    });

    await expect(import("@/lib/env")).rejects.toThrow(
      "Variáveis de ambiente inválidas",
    );
  });
});
