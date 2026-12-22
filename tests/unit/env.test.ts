import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const validEnv = {
  DATABASE_URL:
    "postgresql://jusscale:jusscale@localhost:5432/jusscale?schema=public",
  DIRECT_URL:
    "postgresql://jusscale:jusscale@localhost:5432/jusscale?schema=public",
  BETTER_AUTH_SECRET: "a".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
  RESEND_API_KEY: "",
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
});
