import type { Client, Prisma } from "@/lib/generated/prisma/client";
import { diffChangedFields } from "@/lib/audit";
import {
  clientFormSchema,
  clientIdSchema,
  listClientsSchema,
  type ClientFormInput,
} from "@/lib/schemas/client";
import { requireAuthenticatedTenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  ClientDocumentInUseError,
  ClientNotFoundError,
  ForbiddenError,
} from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

export type ClientListResult = {
  items: Client[];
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

function parseClientId(clientId: unknown): string {
  const parsed = clientIdSchema.safeParse(clientId);

  if (!parsed.success) {
    throw new ClientNotFoundError();
  }

  return parsed.data;
}

function assertCanManageArchive(): void {
  const { role } = requireAuthenticatedTenantContext();

  if (!ADMIN_ROLES.has(role)) {
    throw new ForbiddenError(
      "Apenas OWNER ou ADMIN podem arquivar ou restaurar clientes.",
    );
  }
}

function toWritableData(input: unknown) {
  const data: ClientFormInput = clientFormSchema.parse(input);

  return {
    personType: data.personType,
    name: data.name,
    email: data.email ?? null,
    phone: data.phone ?? null,
    document: data.document ?? null,
    notes: data.notes ?? null,
  };
}

export async function listClients(
  input: unknown = {},
): Promise<ClientListResult> {
  const { search, status, page, pageSize } = listClientsSchema.parse(input);

  const filters: Prisma.ClientWhereInput[] = [
    status === "archived"
      ? { archivedAt: { not: null } }
      : { archivedAt: null },
  ];

  if (search) {
    const or: Prisma.ClientWhereInput[] = [
      { name: { contains: search, mode: "insensitive" } },
    ];

    if (/^[\d.\-/\s]+$/.test(search)) {
      const documentDigits = search.replace(/\D/g, "");

      if (documentDigits.length > 0) {
        or.push({ document: { contains: documentDigits } });
      }
    }

    filters.push({ OR: or });
  }

  const where: Prisma.ClientWhereInput = { AND: filters };
  const db = tenantDb();

  const [items, total] = await Promise.all([
    db.client.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.client.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getClient(clientId: unknown): Promise<Client> {
  const id = parseClientId(clientId);
  const client = await tenantDb().client.findFirst({
    where: { id },
  });

  if (!client) {
    throw new ClientNotFoundError();
  }

  return client;
}

export async function createClient(input: unknown): Promise<Client> {
  const data = toWritableData(input);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    try {
      const created = await tx.client.create({
        data,
      } as unknown as Prisma.ClientCreateArgs);

      await recordAudit(
        {
          entityType: "client",
          entityId: created.id,
          action: "client.created",
          changedFields: diffChangedFields(null, data),
        },
        tx,
      );

      return created;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        throw new ClientDocumentInUseError();
      }

      throw error;
    }
  });
}

export async function updateClient(
  clientId: unknown,
  input: unknown,
): Promise<Client> {
  const id = parseClientId(clientId);
  const data = toWritableData(input);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.client.findFirst({ where: { id } });

    if (!existing) {
      throw new ClientNotFoundError();
    }

    try {
      const updated = await tx.client.update({
        where: { id },
        data,
      });

      await recordAudit(
        {
          entityType: "client",
          entityId: id,
          action: "client.updated",
          changedFields: diffChangedFields(existing, data),
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        throw new ClientDocumentInUseError();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        throw new ClientNotFoundError();
      }

      throw error;
    }
  });
}

export async function archiveClient(clientId: unknown): Promise<Client> {
  assertCanManageArchive();
  const id = parseClientId(clientId);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    try {
      const updated = await tx.client.update({
        where: { id },
        data: { archivedAt: new Date() },
      });

      await recordAudit(
        {
          entityType: "client",
          entityId: id,
          action: "client.archived",
          changedFields: ["archivedAt"],
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new ClientNotFoundError();
      }

      throw error;
    }
  });
}

export async function restoreClient(clientId: unknown): Promise<Client> {
  assertCanManageArchive();
  const id = parseClientId(clientId);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    try {
      const updated = await tx.client.update({
        where: { id },
        data: { archivedAt: null },
      });

      await recordAudit(
        {
          entityType: "client",
          entityId: id,
          action: "client.restored",
          changedFields: ["archivedAt"],
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new ClientNotFoundError();
      }

      throw error;
    }
  });
}

export type ClientOption = {
  id: string;
  name: string;
  archivedAt: Date | null;
};

export async function listClientOptions(options?: {
  activeOnly?: boolean;
}): Promise<ClientOption[]> {
  return tenantDb().client.findMany({
    where: options?.activeOnly ? { archivedAt: null } : undefined,
    select: { id: true, name: true, archivedAt: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}
