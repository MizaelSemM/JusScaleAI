import type {
  CollectionLink,
  Form,
  FormVersion,
  Prisma,
} from "@/lib/generated/prisma/client";
import { diffChangedFields } from "@/lib/audit";
import {
  computeExpiresAt,
  generateCollectionToken,
  hashCollectionToken,
} from "@/lib/collection-token";
import {
  createCollectionLinkSchema,
  listCollectionLinksSchema,
  revokeCollectionLinkSchema,
} from "@/lib/schemas/collection";
import { requireAuthenticatedTenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  ClientArchivedError,
  CollectionLinkNotFoundError,
  FormNotPublishedError,
  MatterArchivedError,
  MatterNotFoundError,
} from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

function isLinkAvailable(
  link: Pick<CollectionLink, "status" | "expiresAt" | "revokedAt">,
): boolean {
  const now = new Date();
  const expired =
    link.status === "REVOGADO" ||
    (link.expiresAt && link.expiresAt.getTime() <= now.getTime());
  return link.status === "ATIVO" && !expired && link.revokedAt === null;
}

export type CollectionLinkSummary = Pick<
  CollectionLink,
  | "id"
  | "status"
  | "expiresAt"
  | "revokedAt"
  | "createdAt"
  | "lastAccessedAt"
  | "accessCount"
> & {
  /** Data de envio da resposta; presente => link concluído. */
  submittedAt: Date | null;
  formVersion: Pick<FormVersion, "version" | "publishedAt"> & {
    form: Pick<Form, "id" | "name" | "status">;
  };
};

export type PublishedFormOption = {
  id: string;
  name: string;
};

/** Lista as versões publicadas disponíveis para gerar um link. */
export async function listPublishedFormVersions(): Promise<
  PublishedFormOption[]
> {
  const db = tenantDb();
  const forms = await db.form.findMany({
    where: {
      currentVersion: { gt: 0 },
      status: { not: "ARQUIVADO" },
      archivedAt: null,
    },
    select: { id: true, name: true, currentVersion: true },
    orderBy: [{ name: "asc" }],
  });

  if (forms.length === 0) {
    return [];
  }

  // Consultas escalares separadas: o guard de tenantDb() bloqueia filtros
  // relacionais (por exemplo `where: { form: { status: ... } }`).
  const versions = await db.formVersion.findMany({
    where: { formId: { in: forms.map((form) => form.id) } },
    select: { id: true, formId: true, version: true },
  });

  const versionsByFormAndNumber = new Map(
    versions.map((version) => [
      `${version.formId}:${version.version}`,
      version,
    ]),
  );

  return forms.flatMap((form) => {
    const version = versionsByFormAndNumber.get(
      `${form.id}:${form.currentVersion}`,
    );

    if (!version) {
      return [];
    }

    return [{ id: version.id, name: `${form.name} · v${version.version}` }];
  });
}

export type CollectionLinkCreated = {
  link: CollectionLinkSummary;
  /** Token exibido apenas uma vez, na criação. Nunca persistido em claro. */
  token: string;
};

type LinkWithVersion = CollectionLink & {
  formVersion: Pick<FormVersion, "version" | "publishedAt"> & {
    form: Pick<Form, "id" | "name" | "status">;
  };
  formResponse?: { submittedAt: Date } | null;
};

function toLinkSummary(link: LinkWithVersion): CollectionLinkSummary {
  return {
    id: link.id,
    status: link.status,
    expiresAt: link.expiresAt,
    revokedAt: link.revokedAt,
    createdAt: link.createdAt,
    lastAccessedAt: link.lastAccessedAt,
    accessCount: link.accessCount,
    submittedAt: link.formResponse?.submittedAt ?? null,
    formVersion: {
      version: link.formVersion.version,
      publishedAt: link.formVersion.publishedAt,
      form: {
        id: link.formVersion.form.id,
        name: link.formVersion.form.name,
        status: link.formVersion.form.status,
      },
    },
  };
}

export async function createCollectionLink(
  input: unknown,
): Promise<CollectionLinkCreated> {
  const data = createCollectionLinkSchema.parse(input);
  const db = tenantDb();
  const context = requireAuthenticatedTenantContext();

  return db.$transaction(async (tx) => {
    const matter = await tx.matter.findFirst({
      where: { id: data.matterId },
      include: {
        client: {
          select: { id: true, archivedAt: true },
        },
      },
    });

    if (!matter) {
      throw new MatterNotFoundError();
    }

    if (matter.archivedAt !== null || matter.status === "ARQUIVADO") {
      throw new MatterArchivedError();
    }

    if (matter.client.archivedAt !== null) {
      throw new ClientArchivedError();
    }

    const formVersion = await tx.formVersion.findFirst({
      where: { id: data.formVersionId },
      include: {
        form: {
          select: {
            id: true,
            name: true,
            status: true,
            archivedAt: true,
          },
        },
      },
    });

    if (!formVersion) {
      throw new FormNotPublishedError();
    }

    if (
      formVersion.form.status === "ARQUIVADO" ||
      formVersion.form.archivedAt !== null
    ) {
      throw new FormNotPublishedError();
    }

    const token = generateCollectionToken();
    const tokenHash = hashCollectionToken(token);
    const expiresAt = computeExpiresAt(data.expiresInDays);

    try {
      const created = await tx.collectionLink.create({
        data: {
          matterId: data.matterId,
          formVersionId: data.formVersionId,
          tokenHash,
          expiresAt,
          createdByUserId: context.userId,
        },
      } as unknown as Prisma.CollectionLinkCreateArgs);

      const withVersion = await tx.collectionLink.findFirst({
        where: { id: created.id },
        include: {
          formVersion: {
            include: {
              form: {
                select: { id: true, name: true, status: true },
              },
            },
          },
          formResponse: {
            select: { submittedAt: true },
          },
        },
      });

      if (!withVersion) {
        throw new CollectionLinkNotFoundError();
      }

      await recordAudit(
        {
          entityType: "collection_link",
          entityId: created.id,
          action: "collection_link.created",
          changedFields: diffChangedFields(null, {
            matterId: data.matterId,
            formVersionId: data.formVersionId,
            expiresAt,
          }),
        },
        tx,
      );

      return {
        link: toLinkSummary(withVersion),
        token,
      };
    } catch (error) {
      if ((error as { code?: string }).code === "P2025") {
        throw new CollectionLinkNotFoundError();
      }

      throw error;
    }
  });
}

export async function listCollectionLinksForMatter(
  input: unknown,
): Promise<CollectionLinkSummary[]> {
  const { matterId } = listCollectionLinksSchema.parse(
    typeof input === "string" ? { matterId: input } : input,
  );
  const db = tenantDb();

  const matter = await db.matter.findFirst({
    where: { id: matterId },
    select: { id: true },
  });

  if (!matter) {
    throw new MatterNotFoundError();
  }

  const links = await db.collectionLink.findMany({
    where: { matterId },
    include: {
      formVersion: {
        include: {
          form: {
            select: { id: true, name: true, status: true },
          },
        },
      },
      formResponse: {
        select: { submittedAt: true },
      },
    },
    orderBy: [{ createdAt: "desc" }],
  });

  return links.map(toLinkSummary);
}

export async function revokeCollectionLink(
  input: unknown,
): Promise<CollectionLink> {
  const parsed = revokeCollectionLinkSchema.safeParse(input);

  if (!parsed.success) {
    throw new CollectionLinkNotFoundError();
  }

  const linkId = parsed.data.linkId;
  const db = tenantDb();
  requireAuthenticatedTenantContext();

  return db.$transaction(async (tx) => {
    const existing = await tx.collectionLink.findFirst({
      where: { id: linkId },
    });

    if (!existing) {
      throw new CollectionLinkNotFoundError();
    }

    if (!isLinkAvailable(existing)) {
      return existing;
    }

    const nextData = {
      status: "REVOGADO" as const,
      revokedAt: existing.revokedAt ?? new Date(),
    };

    try {
      const updated = await tx.collectionLink.update({
        where: { id: linkId },
        data: nextData,
      });

      await recordAudit(
        {
          entityType: "collection_link",
          entityId: linkId,
          action: "collection_link.revoked",
          changedFields: diffChangedFields(
            { status: existing.status },
            { status: nextData.status },
          ),
        },
        tx,
      );

      return updated;
    } catch (error) {
      if ((error as { code?: string }).code === "P2025") {
        throw new CollectionLinkNotFoundError();
      }

      throw error;
    }
  });
}

export type { CollectionLink };
