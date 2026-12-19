import { captureRequestError } from "@sentry/nextjs";
import { initSentryServer } from "./sentry.server.config";
import { initSentryEdge } from "./sentry.edge.config";

/**
 * Registra observabilidade quando uma nova instância do servidor Next.js é
 * iniciada. Preserva a falha rápida via `lib/env.ts` e inicializa o Sentry
 * apenas quando `SENTRY_DSN` estiver definido.
 */
export async function register() {
  await import("@/lib/env");

  if (process.env.NEXT_RUNTIME === "edge") {
    initSentryEdge();
  } else {
    initSentryServer();
  }
}

/**
 * Reporta erros de requisição (server) ao Sentry via hook `onRequestError`.
 * Seguro chamar mesmo quando o Sentry não está inicializado (não envia nada).
 */
export const onRequestError: (
  err: unknown,
  request: {
    path: string;
    method: string;
    headers: Record<string, string | string[]>;
  },
  context: {
    routerKind: string;
    routePath: string;
    routeType: string;
  },
) => void = (err, request, context) => {
  captureRequestError(err, request, context);
};
