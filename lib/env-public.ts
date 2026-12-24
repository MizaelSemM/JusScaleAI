import { z } from "zod";

/**
 * Variáveis de ambiente expostas ao cliente (browser).
 *
 * Somente `NEXT_PUBLIC_*` são injetadas pelo Next.js no bundle do cliente.
 * Este módulo encapsula a leitura de `process.env` (permitido dentro de `lib/`)
 * para que o client instrumentation não leia `process.env` diretamente.
 */
const envPublicSchema = z.object({
  NEXT_PUBLIC_SENTRY_DSN: z.string().optional(),
});

const parsed = envPublicSchema.safeParse(process.env);

if (!parsed.success) {
  const details = z.prettifyError(parsed.error);
  console.error(`Variáveis de ambiente públicas inválidas:\n${details}`);
  throw new Error("Variáveis de ambiente públicas inválidas");
}

export const envPublic = parsed.data;
export type EnvPublic = typeof envPublic;
