import { env } from "@/lib/env";
import {
  hashCollectionToken,
  isCollectionLinkExpired,
} from "@/lib/collection-token";
import type { FormDefinition } from "@/lib/forms/field-types";
import {
  computeRetryAfterSeconds,
  evaluateRateLimit,
  getRateLimitWindow,
  hashRateLimitKey,
  PUBLIC_RATE_LIMIT_POLICIES,
  type PublicRateLimitScope,
  type RateLimitDecision,
} from "@/lib/rate-limit";
import { formDefinitionSchema } from "@/lib/schemas/form";
import { generateSubmissionKey } from "@/lib/submission-key";
import { prismaBase } from "@/lib/prisma";
import { runWithPublicTenant } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import { PublicRateLimitError } from "@/server/errors";

/**
 * único ponto do sistema que lê fora de um contexto de tenant autenticado.
 * O lookup por tokenHash não pode usar tenantDb() porque não há organização
 * conhecida antes de resolver o token. Qualquer outro módulo público deve
 * chamar resolvePublicLink()/withResolvedPublicLink(), nunca prismaBase
 * diretamente.
 *
 * Também concentra os contadores globais de rate limit (tabela
 * rate_limit_counters), sem IP em claro: apenas HMAC-SHA256 do IP normalizado
 * com sal rotativo. Nada aqui registra o token, IP, respostas ou nomes de
 * arquivo em log, Sentry ou mensagem de erro.
 */

const INVALID_TOKEN_DELAY_CAP_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRateLimitSecret(): string {
  return env.RATE_LIMIT_SALT ?? env.BETTER_AUTH_SECRET;
}

type ScopedRateLimitInput = {
  scope: PublicRateLimitScope;
  ip: string | null | undefined;
  now?: Date;
};

async function consumeScopedRateLimit(
  input: ScopedRateLimitInput,
): Promise<RateLimitDecision> {
  const now = input.now ?? new Date();
  const policy = PUBLIC_RATE_LIMIT_POLICIES[input.scope];
  const keyHash = hashRateLimitKey({
    ip: input.ip,
    scope: input.scope,
    secret: getRateLimitSecret(),
    now,
  });
  const { windowStart, expiresAt } = getRateLimitWindow(now, policy.windowMs);

  const counter = await prismaBase.rateLimitCounter.upsert({
    where: {
      scope_keyHash_windowStart: {
        scope: input.scope,
        keyHash,
        windowStart,
      },
    },
    create: {
      scope: input.scope,
      keyHash,
      windowStart,
      count: 1,
      expiresAt,
    },
    update: { count: { increment: 1 } },
    select: { count: true },
  });

  // Expurgo oportunista: no primeiro hit de uma janela nova, remove janelas
  // já expiradas. O expurgo explícito também está disponível abaixo.
  if (counter.count === 1) {
    await Promise.resolve(
      prismaBase.rateLimitCounter.deleteMany({
        where: { expiresAt: { lte: windowStart } },
      }),
    ).catch(() => undefined);
  }

  return evaluateRateLimit({
    scope: input.scope,
    count: counter.count,
    now,
  });
}

async function peekScopedRateLimit(input: {
  scope: PublicRateLimitScope;
  ip: string | null | undefined;
  now?: Date;
}): Promise<{ blocked: boolean; retryAfterSeconds: number }> {
  const now = input.now ?? new Date();
  const policy = PUBLIC_RATE_LIMIT_POLICIES[input.scope];
  const keyHash = hashRateLimitKey({
    ip: input.ip,
    scope: input.scope,
    secret: getRateLimitSecret(),
    now,
  });
  const { windowStart, windowEnd } = getRateLimitWindow(now, policy.windowMs);

  const counter = await prismaBase.rateLimitCounter.findUnique({
    where: {
      scope_keyHash_windowStart: {
        scope: input.scope,
        keyHash,
        windowStart,
      },
    },
    select: { count: true },
  });

  if (!counter || counter.count < policy.limit) {
    return { blocked: false, retryAfterSeconds: 0 };
  }

  return {
    blocked: true,
    retryAfterSeconds: computeRetryAfterSeconds(windowEnd, now),
  };
}

/**
 * Rate limit da renderização pública (GET/HEAD /c/*): consome token_read e
 * verifica se o IP já está bloqueado por tentativas inválidas (token_invalid).
 * Chamado pelo proxy, que devolve 429 genérico com cabeçalhos de segurança.
 */
export async function consumePublicPageRateLimit(
  ip: string | null | undefined,
  now: Date = new Date(),
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const invalid = await peekScopedRateLimit({
    scope: "token_invalid",
    ip,
    now,
  });

  if (invalid.blocked) {
    return { allowed: false, retryAfterSeconds: invalid.retryAfterSeconds };
  }

  const read = await consumeScopedRateLimit({
    scope: "token_read",
    ip,
    now,
  });

  return {
    allowed: read.allowed,
    retryAfterSeconds: read.retryAfterSeconds,
  };
}

/**
 * Rate limit das Server Actions públicas (início/confirmação de upload e
 * envio de respostas). Lança PublicRateLimitError quando estoura; as actions
 * convertem em falha genérica `rate_limited`.
 */
export async function consumePublicActionRateLimit(
  scope: "upload_start" | "upload_confirm" | "submit",
  ip: string | null | undefined,
  now: Date = new Date(),
): Promise<void> {
  const decision = await consumeScopedRateLimit({ scope, ip, now });

  if (!decision.allowed) {
    throw new PublicRateLimitError(decision.retryAfterSeconds);
  }
}

export const PUBLIC_FORM_TITLE = "Formulário de coleta de dados";

export type PublicFormView = {
  organizationName: string;
  title: string;
  formName: string;
  formDescription: string | null;
  definition: FormDefinition;
  /** Chave de idempotência gerada no servidor ao renderizar o formulário. */
  submissionKey: string;
};

/**
 * Contexto interno resolvido a partir do token. Nunca deve ser devolvido ao
 * navegador da rota pública: contém IDs internos usados apenas pelos serviços.
 */
export type ResolvedPublicLink = {
  linkId: string;
  organizationId: string;
  matterId: string;
  formVersionId: string;
  organizationName: string;
  formName: string;
  formDescription: string | null;
  definition: FormDefinition;
  submittedAt: Date | null;
};

export type ResolvePublicLinkOptions = {
  /** Permite resolver um link já concluído (usado para idempotência do envio). */
  allowSubmitted?: boolean;
  /** Incrementa accessCount/lastAccessedAt (apenas renderização da página). */
  recordAccess?: boolean;
  /** IP do request (normalizado); usado apenas em HMAC para rate limit. */
  ip?: string | null;
};

async function rejectUnavailable(ip: string | null | undefined): Promise<null> {
  const decision = await consumeScopedRateLimit({
    scope: "token_invalid",
    ip,
  });

  if (!decision.allowed) {
    throw new PublicRateLimitError(decision.retryAfterSeconds);
  }

  const delayMs = Math.min(decision.delayMs, INVALID_TOKEN_DELAY_CAP_MS);
  if (delayMs > 0) {
    await sleep(delayMs);
  }

  return null;
}

async function resolvePublicLinkInternal(
  token: string | null | undefined,
  options: ResolvePublicLinkOptions = {},
): Promise<ResolvedPublicLink | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  const tokenHash = hashCollectionToken(token);
  const ip = options.ip;

  const link = await prismaBase.collectionLink.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      organizationId: true,
      matterId: true,
      formVersionId: true,
      status: true,
      expiresAt: true,
      revokedAt: true,
    },
  });

  if (
    !link ||
    link.status !== "ATIVO" ||
    link.revokedAt !== null ||
    isCollectionLinkExpired(link.expiresAt)
  ) {
    return rejectUnavailable(ip);
  }

  const organization = await prismaBase.organization.findUnique({
    where: { id: link.organizationId },
    select: { name: true },
  });

  if (!organization) {
    return rejectUnavailable(ip);
  }

  return runWithPublicTenant(link.organizationId, async () => {
    const db = tenantDb();

    const matter = await db.matter.findFirst({
      where: { id: link.matterId },
      select: {
        status: true,
        archivedAt: true,
        client: { select: { archivedAt: true } },
      },
    });

    if (
      !matter ||
      matter.archivedAt !== null ||
      matter.status === "ARQUIVADO" ||
      matter.status === "CONCLUIDO" ||
      matter.client.archivedAt !== null
    ) {
      return rejectUnavailable(ip);
    }

    const version = await db.formVersion.findFirst({
      where: { id: link.formVersionId },
      select: {
        definition: true,
        form: {
          select: {
            name: true,
            description: true,
            status: true,
            archivedAt: true,
          },
        },
      },
    });

    if (
      !version ||
      version.form.status === "ARQUIVADO" ||
      version.form.archivedAt !== null
    ) {
      return rejectUnavailable(ip);
    }

    const definition = formDefinitionSchema.safeParse(version.definition);

    if (!definition.success) {
      return rejectUnavailable(ip);
    }

    const existingResponse = await db.formResponse.findFirst({
      where: { collectionLinkId: link.id },
      select: { submittedAt: true },
    });

    if (existingResponse && !options.allowSubmitted) {
      // Link já respondido recebe a mesma resposta genérica e o mesmo custo
      // (contagem token_invalid + atraso progressivo) de token inválido,
      // evitando diferença observável por timing/rate limit.
      return rejectUnavailable(ip);
    }

    if (options.recordAccess !== false && !existingResponse) {
      await db.collectionLink.update({
        where: { id: link.id },
        data: {
          accessCount: { increment: 1 },
          lastAccessedAt: new Date(),
        },
      });
    }

    return {
      linkId: link.id,
      organizationId: link.organizationId,
      matterId: link.matterId,
      formVersionId: link.formVersionId,
      organizationName: organization.name,
      formName: version.form.name,
      formDescription: version.form.description,
      definition: definition.data,
      submittedAt: existingResponse?.submittedAt ?? null,
    };
  });
}

/**
 * Resolve um link público a partir do token em claro.
 *
 * Retorna SEMPRE null para token inexistente, expirado, revogado, inválido,
 * de atendimento arquivado/concluído ou cliente arquivado — a rota pública
 * usa uma única resposta genérica para todos esses casos, impedindo
 * enumeração. Também retorna null quando o link já recebeu uma submissão
 * (um link = uma submissão; reenvio exige novo link). Em caso de sucesso,
 * atualiza accessCount/lastAccessedAt de forma atômica, sem IP, user-agent ou
 * qualquer dado pessoal.
 */
export async function resolvePublicLink(
  token: string | null | undefined,
  context?: { ip?: string | null },
): Promise<PublicFormView | null> {
  const resolved = await resolvePublicLinkInternal(token, {
    allowSubmitted: false,
    recordAccess: true,
    ip: context?.ip,
  });

  if (!resolved) {
    return null;
  }

  return {
    organizationName: resolved.organizationName,
    title: PUBLIC_FORM_TITLE,
    formName: resolved.formName,
    formDescription: resolved.formDescription,
    definition: resolved.definition,
    submissionKey: generateSubmissionKey(),
  };
}

/**
 * Revalida o link a cada chamada pública e executa o handler já dentro do
 * contexto público de tenant (sem usuário/papel). Retorna null quando o link
 * não está disponível, mantendo a mesma resposta genérica.
 */
export async function withResolvedPublicLink<T>(
  token: string | null | undefined,
  options: ResolvePublicLinkOptions,
  handler: (resolved: ResolvedPublicLink) => Promise<T> | T,
): Promise<T | null> {
  const resolved = await resolvePublicLinkInternal(token, options);

  if (!resolved) {
    return null;
  }

  return runWithPublicTenant(resolved.organizationId, () => handler(resolved));
}

/**
 * Operação de sistema (expurgo por cron/script) que precisa enxergar todas
 * as organizações. Único uso de prismaBase fora da resolução por token,
 * mantido no mesmo módulo da exceção P-12 para não ampliar a allowlist.
 * Retorna apenas metadados não sensíveis de uploads pendentes antigos.
 */
export async function findExpiredPendingUploads(cutoff: Date): Promise<
  Array<{
    id: string;
    organizationId: string;
    storageKey: string;
  }>
> {
  return prismaBase.uploadedFile.findMany({
    where: {
      status: "PENDENTE",
      createdAt: { lt: cutoff },
    },
    select: {
      id: true,
      organizationId: true,
      storageKey: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Operação de sistema para uploads CONFIRMADOS órfãos: arquivos sem resposta
 * vinculada (`responseId` nulo) cujo link já está indisponível (expirado,
 * revogado ou já respondido). Links ativos ainda podem receber submissão, por
 * isso seus arquivos confirmados não são expurgados. Mantido em public-links.ts
 * pelo mesmo motivo de P-12 (varredura entre organizações).
 */
export async function findOrphanConfirmedUploads(now: Date): Promise<
  Array<{
    id: string;
    organizationId: string;
    storageKey: string;
  }>
> {
  return prismaBase.uploadedFile.findMany({
    where: {
      status: "CONFIRMADO",
      responseId: null,
      collectionLink: {
        is: {
          OR: [
            { status: { not: "ATIVO" } },
            { revokedAt: { not: null } },
            { expiresAt: { lte: now } },
            { formResponse: { isNot: null } },
          ],
        },
      },
    },
    select: {
      id: true,
      organizationId: true,
      storageKey: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Expurgo explícito de janelas antigas de rate limit (cron/script/testes).
 * Oportunisticamente também ocorre no primeiro hit de cada janela nova.
 */
export async function purgeExpiredRateLimitCounters(
  now: Date = new Date(),
): Promise<{ deleted: number }> {
  const result = await prismaBase.rateLimitCounter.deleteMany({
    where: { expiresAt: { lte: now } },
  });

  return { deleted: result.count };
}
