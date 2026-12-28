import { z } from "zod";

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: "Deve ser uma URL PostgreSQL (postgres:// ou postgresql://)",
});

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    DATABASE_URL: postgresUrl,
    DIRECT_URL: postgresUrl,
    // Banco PostgreSQL dedicado ao E2E (Playwright). Nunca pode apontar para o
    // banco de desenvolvimento/produção da aplicação; validado em runtime pelo
    // servidor E2E e pelo cleanup (tests/helpers/e2e-db.ts).
    E2E_DATABASE_URL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      postgresUrl.optional(),
    ),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32, "BETTER_AUTH_SECRET deve ter ao menos 32 caracteres"),
    BETTER_AUTH_URL: z.url({
      protocol: /^https?$/,
      error: "BETTER_AUTH_URL deve ser uma URL http(s) válida",
    }),
    RESEND_API_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    EMAIL_FROM: z
      .string()
      .trim()
      .min(1)
      .default("JusScale AI <onboarding@resend.dev>"),
    // Sal secreto para HMAC do rate limit público. O IP nunca é persistido em
    // claro; a chave deriva de HMAC(IP, sal rotativo por período).
    RATE_LIMIT_SALT: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .trim()
        .min(32, "RATE_LIMIT_SALT deve ter ao menos 32 caracteres")
        .optional(),
    ),
    // Storage local isolado para E2E (Playwright). Desligado por padrão e
    // proibido em produção: usado apenas pelo job E2E contra build local.
    E2E_FILE_STORAGE: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.enum(["1"]).optional(),
    ),
    E2E_FILE_STORAGE_DIR: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    // Preenchido pela Vercel ("production", "preview", "development").
    // Usado para impedir o storage local de E2E em produção.
    VERCEL_ENV: z.string().optional(),
    NEXT_PHASE: z.string().optional(),
    // Runtime do Next.js ("nodejs"/"edge") e release opcional do Sentry.
    NEXT_RUNTIME: z.string().optional(),
    SENTRY_RELEASE: z.string().optional(),
    // Sentry — opcionais. Sem SENTRY_DSN o SDK fica desligado e o build passa.
    SENTRY_DSN: z.string().optional(),
    SENTRY_ORG: z.string().optional(),
    SENTRY_PROJECT: z.string().optional(),
    SENTRY_AUTH_TOKEN: z.string().optional(),
    // Storage privado S3-compatível (Supabase Storage/S3/MinIO). Opcionais em
    // desenvolvimento/testes; obrigatórias para o adapter de produção em runtime.
    STORAGE_S3_ENDPOINT: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .url({
          protocol: /^https?$/,
          error: "STORAGE_S3_ENDPOINT deve ser uma URL http(s) válida",
        })
        .optional(),
    ),
    STORAGE_S3_REGION: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).default("us-east-1"),
    ),
    STORAGE_S3_BUCKET: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    STORAGE_S3_ACCESS_KEY_ID: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    STORAGE_S3_SECRET_ACCESS_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
  })
  .superRefine((value, ctx) => {
    const isBuildPhase = value.NEXT_PHASE === "phase-production-build";

    if (
      value.NODE_ENV === "production" &&
      !value.RESEND_API_KEY &&
      !isBuildPhase
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "RESEND_API_KEY é obrigatória em produção",
      });
    }

    const storageVariables = [
      "STORAGE_S3_ENDPOINT",
      "STORAGE_S3_BUCKET",
      "STORAGE_S3_ACCESS_KEY_ID",
      "STORAGE_S3_SECRET_ACCESS_KEY",
    ] as const;
    const configuredStorageVariables = storageVariables.filter(
      (key) => value[key] !== undefined,
    );

    if (
      configuredStorageVariables.length > 0 &&
      configuredStorageVariables.length < storageVariables.length
    ) {
      for (const key of storageVariables) {
        if (value[key] === undefined) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "Configuração de storage S3 incompleta",
          });
        }
      }
    }

    // Em runtime de produção o app só pode subir com o bucket privado
    // configurado (ou no E2E local explicitamente isolado). O build e o E2E
    // local ficam de fora; Vercel produção nunca aceita E2E_FILE_STORAGE.
    if (
      value.NODE_ENV === "production" &&
      !isBuildPhase &&
      value.E2E_FILE_STORAGE !== "1" &&
      configuredStorageVariables.length === 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["STORAGE_S3_BUCKET"],
        message: "Storage privado S3 é obrigatório em produção",
      });
    }

    if (value.E2E_FILE_STORAGE === "1") {
      if (value.VERCEL_ENV === "production") {
        ctx.addIssue({
          code: "custom",
          path: ["E2E_FILE_STORAGE"],
          message: "E2E_FILE_STORAGE não é permitido em produção",
        });
      }

      if (!value.E2E_FILE_STORAGE_DIR) {
        ctx.addIssue({
          code: "custom",
          path: ["E2E_FILE_STORAGE_DIR"],
          message: "E2E_FILE_STORAGE_DIR é obrigatória com E2E_FILE_STORAGE=1",
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = z.prettifyError(parsed.error);
  console.error(`Variáveis de ambiente inválidas:\n${details}`);
  throw new Error("Variáveis de ambiente inválidas");
}

export const env = parsed.data;
export type Env = typeof env;
