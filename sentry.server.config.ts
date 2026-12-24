import * as Sentry from "@sentry/nextjs";
import { env } from "@/lib/env";
import { beforeBreadcrumb, beforeSend } from "@/lib/sentry";

/**
 * Inicializa o Sentry no runtime Node.js (server).
 *
 * Só envia eventos quando `SENTRY_DSN` estiver definido. Sem DSN, o SDK fica
 * desligado e o build passa. Sem `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT`
 * não há upload de sourcemaps (apenas warning no build).
 */
export function initSentryServer() {
  if (!env.SENTRY_DSN) {
    return;
  }

  Sentry.init({
    dsn: env.SENTRY_DSN,
    enabled: true,
    environment: env.NODE_ENV,
    release: process.env._sentryRelease ?? undefined,

    // RNF-09: nunca enviar dados pessoais nem conteúdo de documentos.
    // `sendDefaultPii` foi substituído por `dataCollection` no SDK v11.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      urlQueryParams: false,
      httpBodies: [],
      stackFrameVariables: false,
      databaseQueryData: false,
    },

    // Sem tracing e sem session replay.
    tracesSampleRate: 0,

    beforeSend,
    beforeBreadcrumb,
  });
}
