import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../lib/generated/prisma/client";

/**
 * Helpers do banco dedicado ao E2E (Playwright).
 *
 * Regras de segurança:
 * - E2E_DATABASE_URL é obrigatória e deve ser um banco PostgreSQL separado de
 *   DATABASE_URL/DIRECT_URL da aplicação (nunca desenvolvimento/produção).
 * - O cleanup só remove registros marcados como E2E (organizações com prefixo
 *   "[E2E] " e usuários com e-mail "@e2e.jusscale.test"), preservando qualquer
 *   outro dado que exista no banco.
 * - As tabelas append-only/imutáveis (`audit_logs`, `form_versions` e os
 *   `forms` publicados que as referenciam) permanecem por design, como nos
 *   testes de integração; não há SQL cru para burlar triggers.
 */

export const E2E_MARKER = "[E2E]";
export const E2E_EMAIL_DOMAIN = "e2e.jusscale.test";

type EnvLike = Record<string, string | undefined>;

export function parsePostgresDatabaseIdentity(
  rawValue: string | null | undefined,
  label = "E2E_DATABASE_URL",
): string {
  const raw = rawValue?.trim();

  if (!raw) {
    throw new Error(`${label} não configurada.`);
  }

  let parsed: URL;

  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} deve ser uma URL PostgreSQL válida.`);
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`${label} deve ser uma URL PostgreSQL válida.`);
  }

  if (!parsed.hostname || parsed.pathname.replace(/^\/+/, "").length === 0) {
    throw new Error(`${label} deve informar host e nome do banco.`);
  }

  const port = parsed.port || "5432";
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));

  return `${parsed.hostname.toLowerCase()}:${port}/${database}`;
}

export function assertSafeE2eDatabaseEnv(env: EnvLike = process.env): string {
  if (env.VERCEL_ENV === "production") {
    throw new Error(
      "E2E não é permitido com VERCEL_ENV=production nem contra banco de produção.",
    );
  }

  const e2eUrl = env.E2E_DATABASE_URL?.trim();

  if (!e2eUrl) {
    throw new Error(
      "E2E_DATABASE_URL é obrigatória para o E2E. Configure um banco PostgreSQL dedicado (ex.: jusscale_e2e); nunca use o banco da aplicação.",
    );
  }

  const e2eIdentity = parsePostgresDatabaseIdentity(e2eUrl, "E2E_DATABASE_URL");

  for (const appKey of ["DATABASE_URL", "DIRECT_URL"] as const) {
    const appRaw = env[appKey]?.trim();

    if (!appRaw) {
      throw new Error(
        `${appKey} não configurada; não é possível validar que o banco E2E é dedicado.`,
      );
    }

    const appIdentity = parsePostgresDatabaseIdentity(appRaw, appKey);

    if (e2eIdentity === appIdentity) {
      throw new Error(
        `E2E_DATABASE_URL aponta para o mesmo banco da aplicação (${appKey}). Use um banco PostgreSQL dedicado ao E2E.`,
      );
    }
  }

  return e2eUrl;
}

export function createE2ePrismaClient(
  databaseUrl: string = assertSafeE2eDatabaseEnv(),
): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
  });
}

function markerLabel(label: string): string {
  return label.trim().replace(/\s+/g, " ").slice(0, 180);
}

export function e2eMarkerName(label: string): string {
  return `${E2E_MARKER} ${markerLabel(label)}`;
}

export function e2eEmail(label: string): string {
  const runId = (process.env.E2E_RUN_ID ?? "local")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(-16);
  const safeLabel = markerLabel(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return `e2e-${runId || "local"}-${safeLabel || "user"}@${E2E_EMAIL_DOMAIN}`;
}

export type E2eCleanupResult = {
  uploadedFiles: number;
  formResponses: number;
  collectionLinks: number;
  matters: number;
  clients: number;
  memberships: number;
  sessions: number;
  accounts: number;
  verifications: number;
  organizations: number;
  users: number;
};

/**
 * Remove dados marcados como E2E em ordem compatível com as FKs RESTRICT.
 * Exportado para testes unitários com client injetado.
 */
export async function cleanupMarkedE2eData(
  prisma: PrismaClient,
): Promise<E2eCleanupResult> {
  const markedOrganizations = await prisma.organization.findMany({
    where: { name: { startsWith: `${E2E_MARKER} ` } },
    select: { id: true },
  });
  const markedUsers = await prisma.user.findMany({
    where: {
      email: {
        endsWith: `@${E2E_EMAIL_DOMAIN}`,
        mode: "insensitive",
      },
    },
    select: { id: true, email: true },
  });

  const organizationIds = markedOrganizations.map((org) => org.id);
  const userIds = markedUsers.map((user) => user.id);
  const userEmails = markedUsers.map((user) => user.email);

  const result: E2eCleanupResult = {
    uploadedFiles: 0,
    formResponses: 0,
    collectionLinks: 0,
    matters: 0,
    clients: 0,
    memberships: 0,
    sessions: 0,
    accounts: 0,
    verifications: 0,
    organizations: 0,
    users: 0,
  };

  if (organizationIds.length === 0 && userIds.length === 0) {
    return result;
  }

  return prisma.$transaction(async (tx) => {
    if (organizationIds.length > 0) {
      result.uploadedFiles = (
        await tx.uploadedFile.deleteMany({
          where: { organizationId: { in: organizationIds } },
        })
      ).count;
      result.formResponses = (
        await tx.formResponse.deleteMany({
          where: { organizationId: { in: organizationIds } },
        })
      ).count;
      result.collectionLinks = (
        await tx.collectionLink.deleteMany({
          where: { organizationId: { in: organizationIds } },
        })
      ).count;
      result.matters = (
        await tx.matter.deleteMany({
          where: { organizationId: { in: organizationIds } },
        })
      ).count;
      result.clients = (
        await tx.client.deleteMany({
          where: { organizationId: { in: organizationIds } },
        })
      ).count;
    }

    const membershipFilters: Array<Record<string, unknown>> = [];
    if (organizationIds.length > 0) {
      membershipFilters.push({ organizationId: { in: organizationIds } });
    }
    if (userIds.length > 0) {
      membershipFilters.push({ userId: { in: userIds } });
    }
    if (membershipFilters.length > 0) {
      result.memberships = (
        await tx.membership.deleteMany({
          where: { OR: membershipFilters },
        })
      ).count;
    }

    if (userIds.length > 0) {
      result.sessions = (
        await tx.session.deleteMany({ where: { userId: { in: userIds } } })
      ).count;
      result.accounts = (
        await tx.account.deleteMany({ where: { userId: { in: userIds } } })
      ).count;
    }

    if (userEmails.length > 0) {
      result.verifications = (
        await tx.verification.deleteMany({
          where: { identifier: { in: userEmails } },
        })
      ).count;
    }

    if (organizationIds.length > 0) {
      result.organizations = (
        await tx.organization.deleteMany({
          where: { id: { in: organizationIds } },
        })
      ).count;
    }

    if (userIds.length > 0) {
      result.users = (
        await tx.user.deleteMany({ where: { id: { in: userIds } } })
      ).count;
    }

    return result;
  });
}

export async function cleanupLeftoverE2eData(): Promise<E2eCleanupResult> {
  const databaseUrl = assertSafeE2eDatabaseEnv();
  const prisma = createE2ePrismaClient(databaseUrl);

  try {
    return await cleanupMarkedE2eData(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
