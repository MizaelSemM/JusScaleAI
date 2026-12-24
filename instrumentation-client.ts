import * as Sentry from "@sentry/nextjs";
import { captureRouterTransitionStart } from "@sentry/nextjs";
import { envPublic } from "@/lib/env-public";
import { beforeBreadcrumb, beforeSend } from "@/lib/sentry";

/**
 * Inicializa o Sentry no cliente (browser).
 *
 * Só envia eventos quando `NEXT_PUBLIC_SENTRY_DSN` estiver definido. Sem DSN,
 * o SDK fica desligado. Nenhum dado pessoal é enviado (`sendDefaultPii`
 * equivalente via `dataCollection` desligado).
 */
if (envPublic.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: envPublic.NEXT_PUBLIC_SENTRY_DSN,
    enabled: true,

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

/**
 * Registra navegações do App Router no Sentry (apenas se o DSN estiver definido).
 */
export function onRouterTransitionStart(
  url: string,
  navigationType: string,
): void {
  if (!envPublic.NEXT_PUBLIC_SENTRY_DSN) {
    return;
  }
  captureRouterTransitionStart(url, navigationType);
}
