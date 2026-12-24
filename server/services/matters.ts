import type {
  Client,
  Matter,
  MatterStatus,
  Prisma,
} from "@/lib/generated/prisma/client";
import { diffChangedFields } from "@/lib/audit";
import { isValidMatterStatusTransition } from "@/lib/matter-status";
import {
  createMatterSchema,
  listMattersSchema,
  matterIdSchema,
  matterStatusSchema,
  updateMatterSchema,
} from "@/lib/schemas/matter";
import { requireAuthenticatedTenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  ClientArchivedError,
  ClientNotFoundError,
  ForbiddenError,
  InvalidMatterStatusTransitionError,
  MatterArchivedError,
  MatterNotFoundError,
} from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

export type MatterClientSummary = Pick<
  Client,
  "id" | "name" | "personType" | "document"
>;

export type MatterWithClient = Matter & {
  client: MatterClientSummary;
};

export type MatterListResult = {
  items: MatterWithClient[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

function parseMatterId(matterId: unknown): string {
  const parsed = matterIdSchema.safeParse(matterId);

  if (!parsed.success) {
    throw new MatterNotFoundError();
  }

  return parsed.data;
}

function assertCanManageArchive(): void {
  const { role } = requireAuthenticatedTenantContext();

  if (!ADMIN_ROLES.has(role)) {
    throw new ForbiddenError(
      "Apenas OWNER ou ADMIN podem arquivar atendimentos.",
    );
  }
}

function isArchivedMatter(matter: Pick<Matter, "status" | "archivedAt">) {
  return matter.status === "ARQUIVADO" || matter.archivedAt !== null;
}

const CLIENT_SUMMARY_SELECT = {
  id: true,
  name: true,
  personType: true,
  document: true,
} satisfies Prisma.ClientSelect;

async function loadClientSummary(
  clientId: string,
): Promise<MatterClientSummary> {
  const client = await tenantDb().client.findFirst({
    where: { id: clientId },
    select: CLIENT_SUMMARY_SELECT,
  });

  if (!client) {
    throw new ClientNotFoundError();
  }

  return client;
}

async function attachClients(matters: Matter[]): Promise<MatterWithClient[]> {
  if (matters.length === 0) {
    return [];
  }

  const clientIds = [...new Set(matters.map((matter) => matter.clientId))];
  const clients = await tenantDb().client.findMany({
    where: { id: { in: clientIds } },
    select: CLIENT_SUMMARY_SELECT,
  });
  const clientsById = new Map(clients.map((client) => [client.id, client]));

  return matters.map((matter) => {
    const client = clientsById.get(matter.clientId);

    if (!client) {
      throw new ClientNotFoundError();
    }

    return { ...matter, client };
  });
}

export async function listMatters(
  input: unknown = {},
): Promise<MatterListResult> {
  const { clientId, status, search, page, pageSize } =
    listMattersSchema.parse(input);

  const filters: Prisma.MatterWhereInput[] = [];

  if (clientId) {
    filters.push({ clientId });
  }

  if (status !== "all") {
    filters.push({ status });
  }

  if (search) {
    filters.push({
      OR: [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { area: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.MatterWhereInput | undefined =
    filters.length > 0 ? { AND: filters } : undefined;
  const db = tenantDb();

  const [matters, total] = await Promise.all([
    db.matter.findMany({
      where,
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.matter.count({ where }),
  ]);

  return {
    items: await attachClients(matters),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getMatter(matterId: unknown): Promise<MatterWithClient> {
  const id = parseMatterId(matterId);
  const matter = await tenantDb().matter.findFirst({
    where: { id },
  });

  if (!matter) {
    throw new MatterNotFoundError();
  }

  const client = await loadClientSummary(matter.clientId);

  return { ...matter, client };
}

export async function createMatter(input: unknown): Promise<Matter> {
  const data = createMatterSchema.parse(input);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const client = await tx.client.findFirst({
      where: { id: data.clientId },
      select: { id: true, archivedAt: true },
    });

    if (!client) {
      throw new ClientNotFoundError();
    }

    if (client.archivedAt) {
      throw new ClientArchivedError();
    }

    try {
      const created = await tx.matter.create({
        data: {
          clientId: data.clientId,
          title: data.title,
          description: data.description,
          area: data.area,
        },
      } as unknown as Prisma.MatterCreateArgs);

      await recordAudit(
        {
          entityType: "matter",
          entityId: created.id,
          action: "matter.created",
          changedFields: diffChangedFields(null, {
            clientId: data.clientId,
            title: data.title,
            description: data.description,
            area: data.area,
          }),
        },
        tx,
      );

      return created;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2003")) {
        throw new ClientNotFoundError();
      }

      throw error;
    }
  });
}

export async function updateMatter(
  matterId: unknown,
  input: unknown,
): Promise<Matter> {
  const id = parseMatterId(matterId);
  const data = updateMatterSchema.parse(input);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.matter.findFirst({ where: { id } });

    if (!existing) {
      throw new MatterNotFoundError();
    }

    if (isArchivedMatter(existing)) {
      throw new MatterArchivedError();
    }

    const nextData = {
      title: data.title,
      description: data.description,
      area: data.area,
    };

    try {
      const updated = await tx.matter.update({
        where: { id },
        data: nextData,
      });

      await recordAudit(
        {
          entityType: "matter",
          entityId: id,
          action: "matter.updated",
          changedFields: diffChangedFields(existing, nextData),
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new MatterNotFoundError();
      }

      throw error;
    }
  });
}

export async function changeStatus(
  matterId: unknown,
  nextStatusInput: unknown,
): Promise<Matter> {
  const id = parseMatterId(matterId);
  const nextStatus = matterStatusSchema.parse(nextStatusInput);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.matter.findFirst({ where: { id } });

    if (!existing) {
      throw new MatterNotFoundError();
    }

    if (isArchivedMatter(existing)) {
      throw new MatterArchivedError();
    }

    if (!isValidMatterStatusTransition(existing.status, nextStatus)) {
      throw new InvalidMatterStatusTransitionError(existing.status, nextStatus);
    }

    const nextData = {
      status: nextStatus,
      closedAt: nextStatus === "CONCLUIDO" ? new Date() : null,
    };

    try {
      const updated = await tx.matter.update({
        where: { id },
        data: nextData,
      });

      await recordAudit(
        {
          entityType: "matter",
          entityId: id,
          action: "matter.status_changed",
          changedFields: diffChangedFields(existing, nextData),
          metadata: {
            fromStatus: existing.status,
            toStatus: nextStatus,
          },
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new MatterNotFoundError();
      }

      throw error;
    }
  });
}

export async function archiveMatter(matterId: unknown): Promise<Matter> {
  assertCanManageArchive();
  const id = parseMatterId(matterId);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.matter.findFirst({ where: { id } });

    if (!existing) {
      throw new MatterNotFoundError();
    }

    if (existing.archivedAt && existing.status === "ARQUIVADO") {
      return existing;
    }

    const nextData = {
      status: "ARQUIVADO" as const,
      archivedAt: existing.archivedAt ?? new Date(),
    };

    try {
      const updated = await tx.matter.update({
        where: { id },
        data: nextData,
      });

      await recordAudit(
        {
          entityType: "matter",
          entityId: id,
          action: "matter.archived",
          changedFields: diffChangedFields(existing, nextData),
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new MatterNotFoundError();
      }

      throw error;
    }
  });
}

export type { MatterStatus };
