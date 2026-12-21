import type {
  Breadcrumb,
  BreadcrumbHint,
  ErrorEvent,
  EventHint,
} from "@sentry/core";

/**
 * Cabeçalhos de requisição que nunca devem ser enviados ao Sentry (PII/secrets).
 */
const SENSITIVE_HEADERS = [
  "cookie",
  "set-cookie",
  "set-cookie2",
  "authorization",
  "proxy-authorization",
  "x-api-key",
  "x-auth-token",
  "x-access-token",
  "x-csrf-token",
  "x-xsrf-token",
  "session",
  "x-session",
];

type SentryRequest = {
  method?: string;
  url?: string;
  data?: unknown;
  query_string?: string;
  cookies?: unknown;
  headers: Record<string, string>;
};

type SentryBreadcrumb = {
  type?: string;
  category?: string;
  data?: unknown;
  message?: string;
};

type SentryEvent = ErrorEvent & {
  user?: { id?: string; email?: string; ip?: string };
  request?: SentryRequest;
  contexts?: unknown;
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  breadcrumbs?: SentryBreadcrumb[];
  transaction?: string;
};

function stripSensitiveHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    cleaned[key] = SENSITIVE_HEADERS.includes(key.toLowerCase())
      ? "[Redacted]"
      : value;
  }
  return cleaned;
}

/**
 * Remove o segmento do token de coleta da URL (/c/<token> -> /c/[token]).
 * O token é secreto de acesso: nunca pode chegar ao Sentry em URL,
 * breadcrumb ou nome de transação.
 */
export function stripCollectionToken(
  value: string | undefined,
): string | undefined {
  if (!value) {
    return value;
  }

  return value.replace(/\/c\/[^/?#]+/gi, "/c/[token]");
}

function stripQueryString(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const u = new URL(url);
    u.search = "";
    return stripCollectionToken(u.toString());
  } catch {
    return stripCollectionToken(url);
  }
}

/**
 * Sanitiza um evento antes de ser enviado ao Sentry, removendo qualquer dado
 * pessoal (PII), segredos, cabeçalhos, cookies, corpo da requisição e query
 * strings. Usado como `beforeSend` nos SDKs server e client.
 *
 * Não envia: `user`, `request.data`, `request.headers` sensíveis,
 * `request.cookies`, `request.query_string`, contextos, tags, extra e breadcrumbs
 * com dados de requisição.
 */
export function sanitizeEvent(event: SentryEvent): SentryEvent {
  // Nunca envia dados do usuário autenticado
  event.user = undefined;

  // Requisição: mantém apenas método/caminho sem query string; remove PII
  if (event.request) {
    event.request.url = stripQueryString(event.request.url);
    event.request.data = undefined;
    event.request.query_string = undefined;
    event.request.cookies = undefined;
    if (event.request.headers) {
      event.request.headers = stripSensitiveHeaders(event.request.headers);
    }
  }

  // Remove contextos/tags/extra que podem conter PII
  event.contexts = undefined;
  event.tags = undefined;
  event.extra = undefined;

  // Nome da transação pode conter a URL com o token de coleta.
  event.transaction = stripCollectionToken(event.transaction);

  // Breadcrumbs: remove dados de requisição, limpa o token de mensagens e URL
  // e limita quantidade.
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .map((breadcrumb) => {
        breadcrumb.data = undefined;
        breadcrumb.message = stripCollectionToken(breadcrumb.message);
        return breadcrumb;
      })
      .slice(0, 10);
  }

  return event;
}

/**
 * `beforeSend` compatível com `@sentry/nextjs`.
 */
export function beforeSend(
  event: ErrorEvent,
  hint: EventHint,
): ErrorEvent | null {
  void hint;
  return sanitizeEvent(event as SentryEvent);
}

/**
 * `beforeBreadcrumb` compatível com `@sentry/nextjs`. Remove breadcrumbs que
 * contenham dados de requisição (URL com query string, headers, cookies).
 */
export function beforeBreadcrumb(
  breadcrumb: Breadcrumb,
  hint?: BreadcrumbHint,
): Breadcrumb | null {
  void hint;
  if (breadcrumb.type === "http" && breadcrumb.data) {
    breadcrumb.data = undefined;
  }
  breadcrumb.message = stripCollectionToken(breadcrumb.message);
  return breadcrumb;
}
