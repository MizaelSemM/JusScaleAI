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
    NEXT_PHASE: z.string().optional(),
    // Sentry — opcionais. Sem SENTRY_DSN o SDK fica desligado e o build passa.
    SENTRY_DSN: z.string().optional(),
    SENTRY_ORG: z.string().optional(),
    SENTRY_PROJECT: z.string().optional(),
    SENTRY_AUTH_TOKEN: z.string().optional(),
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
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = z.prettifyError(parsed.error);
  console.error(`Variáveis de ambiente inválidas:\n${details}`);
  throw new Error("Variáveis de ambiente inválidas");
}

export const env = parsed.data;
export type Env = typeof env;
