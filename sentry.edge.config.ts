import * as Sentry from "@sentry/nextjs";
import { env } from "@/lib/env";
import { beforeBreadcrumb, beforeSend } from "@/lib/sentry";

/**
 * Inicializa o Sentry no runtime Edge (Vercel Edge Functions).
 *
 * Sem `SENTRY_DSN` o SDK fica desligado.
 */
export function initSentryEdge() {
  if (!env.SENTRY_DSN) {
    return;
  }

  Sentry.init({
    dsn: env.SENTRY_DSN,
    enabled: true,
    environment: env.NODE_ENV,
    release: process.env._sentryRelease ?? undefined,

    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      urlQueryParams: false,
      httpBodies: [],
      stackFrameVariables: false,
    },

    tracesSampleRate: 0,

    beforeSend,
    beforeBreadcrumb,
  });
}
