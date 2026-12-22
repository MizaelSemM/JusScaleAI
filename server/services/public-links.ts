import {
  hashCollectionToken,
  isCollectionLinkExpired,
} from "@/lib/collection-token";
import type { FormDefinition } from "@/lib/forms/field-types";
import { formDefinitionSchema } from "@/lib/schemas/form";
import { generateSubmissionKey } from "@/lib/submission-key";
import { prismaBase } from "@/lib/prisma";
import { runWithPublicTenant } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";

/**
 * único ponto do sistema que lê fora de um contexto de tenant autenticado.
 * O lookup por tokenHash não pode usar tenantDb() porque não há organização
 * conhecida antes de resolver o token. Qualquer outro módulo público deve
 * chamar resolvePublicLink()/withResolvedPublicLink(), nunca prismaBase
 * diretamente.
 *
 * Nada aqui registra o token em log, Sentry ou mensagem de erro.
 */

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_HITS = 10;
const rateLimit = new Map<string, { count: number; windowStart: number }>();

function allowRequest(tokenHash: string, maxHits: number): boolean {
  const now = Date.now();
  const current = rateLimit.get(tokenHash);
  const limit = Math.max(1, Math.floor(maxHits));

  if (!current || now - current.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateLimit.set(tokenHash, { count: 1, windowStart: now });
    return true;
  }

  if (current.count >= limit) {
    return false;
  }

  current.count += 1;
  return true;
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
  /** Limite básico por minuto; ações públicas usam um teto maior que a leitura. */
  rateLimitMaxHits?: number;
};

async function resolvePublicLinkInternal(
  token: string | null | undefined,
  options: ResolvePublicLinkOptions = {},
): Promise<ResolvedPublicLink | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  const tokenHash = hashCollectionToken(token);

  if (
    !allowRequest(tokenHash, options.rateLimitMaxHits ?? RATE_LIMIT_MAX_HITS)
  ) {
    return null;
  }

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
    return null;
  }

  const organization = await prismaBase.organization.findUnique({
    where: { id: link.organizationId },
    select: { name: true },
  });

  if (!organization) {
    return null;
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
      return null;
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
          },
        },
      },
    });

    if (!version || version.form.status !== "PUBLICADO") {
      return null;
    }

    const definition = formDefinitionSchema.safeParse(version.definition);

    if (!definition.success) {
      return null;
    }

    const existingResponse = await db.formResponse.findFirst({
      where: { collectionLinkId: link.id },
      select: { submittedAt: true },
    });

    if (existingResponse && !options.allowSubmitted) {
      return null;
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
): Promise<PublicFormView | null> {
  const resolved = await resolvePublicLinkInternal(token, {
    allowSubmitted: false,
    recordAccess: true,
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
  const resolved = await resolvePublicLinkInternal(token, {
    rateLimitMaxHits: 120,
    ...options,
  });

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
