import {
  hashCollectionToken,
  isCollectionLinkExpired,
} from "@/lib/collection-token";
import type { FormDefinition } from "@/lib/forms/field-types";
import { formDefinitionSchema } from "@/lib/schemas/form";
import { prismaBase } from "@/lib/prisma";
import { runWithPublicTenant } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";

/**
 * único ponto do sistema que lê fora de um contexto de tenant autenticado.
 * O lookup por tokenHash não pode usar tenantDb() porque não há organização
 * conhecida antes de resolver o token. Qualquer outro módulo público deve
 * chamar resolvePublicLink(), nunca prismaBase diretamente.
 *
 * Nada aqui registra o token em log, Sentry ou mensagem de erro.
 */

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_HITS = 10;
const rateLimit = new Map<string, { count: number; windowStart: number }>();

function allowRequest(tokenHash: string): boolean {
  const now = Date.now();
  const current = rateLimit.get(tokenHash);

  if (!current || now - current.windowStart >= RATE_LIMIT_WINDOW_MS) {
    rateLimit.set(tokenHash, { count: 1, windowStart: now });
    return true;
  }

  if (current.count >= RATE_LIMIT_MAX_HITS) {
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
};

/**
 * Resolve um link público a partir do token em claro.
 *
 * Retorna SEMPRE null para token inexistente, expirado, revogado, inválido,
 * de atendimento arquivado/concluído ou cliente arquivado — a rota pública
 * usa uma única resposta genérica para todos esses casos, impedindo
 * enumeração. Em caso de sucesso, atualiza accessCount/lastAccessedAt de
 * forma atômica, sem IP, user-agent ou qualquer dado pessoal.
 */
export async function resolvePublicLink(
  token: string | null | undefined,
): Promise<PublicFormView | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  const tokenHash = hashCollectionToken(token);

  if (!allowRequest(tokenHash)) {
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

    await db.collectionLink.update({
      where: { id: link.id },
      data: {
        accessCount: { increment: 1 },
        lastAccessedAt: new Date(),
      },
    });

    return {
      organizationName: organization.name,
      title: PUBLIC_FORM_TITLE,
      formName: version.form.name,
      formDescription: version.form.description,
      definition: definition.data,
    };
  });
}
