import type { Form, FormVersion, Prisma } from "@/lib/generated/prisma/client";
import { diffChangedFields } from "@/lib/audit";
import {
  createFormSchema,
  formDefinitionSchema,
  formIdSchema,
  FORM_NAME_MAX_LENGTH,
  listFormsSchema,
  updateFormDraftSchema,
} from "@/lib/schemas/form";
import { requireAuthenticatedTenantContext } from "@/lib/tenant-context";
import { tenantDb } from "@/lib/tenant-prisma";
import {
  ForbiddenError,
  FormAlreadyPublishedError,
  FormArchivedError,
  FormNotFoundError,
  FormWithoutFieldsError,
  InvalidFormDefinitionError,
} from "@/server/errors";
import { recordAudit } from "@/server/services/audit";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);
const COPY_SUFFIX = " (cópia)";

export type FormListResult = {
  items: Form[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type FormWithLatestVersion = Form & {
  latestVersion: FormVersion | null;
};

function hasPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === code
  );
}

function parseFormId(formId: unknown): string {
  const parsed = formIdSchema.safeParse(formId);

  if (!parsed.success) {
    throw new FormNotFoundError();
  }

  return parsed.data;
}

function isArchivedForm(form: Pick<Form, "status" | "archivedAt">): boolean {
  return form.status === "ARQUIVADO" || form.archivedAt !== null;
}

function assertCanManageForm(): void {
  const { role } = requireAuthenticatedTenantContext();

  if (!ADMIN_ROLES.has(role)) {
    throw new ForbiddenError(
      "Apenas OWNER ou ADMIN podem publicar ou arquivar formulários.",
    );
  }
}

function toHeaderSnapshot(form: Pick<Form, "name" | "description" | "area">) {
  return {
    name: form.name,
    description: form.description,
    area: form.area,
  };
}

function toStoredDefinition(definition: unknown): Prisma.InputJsonValue {
  return definition as unknown as Prisma.InputJsonValue;
}

function parseStoredDefinition(definition: unknown) {
  const parsed = formDefinitionSchema.safeParse(definition);

  if (!parsed.success) {
    throw new InvalidFormDefinitionError();
  }

  return parsed.data;
}

function duplicatedFormName(name: string): string {
  const base = name
    .slice(0, FORM_NAME_MAX_LENGTH - COPY_SUFFIX.length)
    .trimEnd();
  return `${base}${COPY_SUFFIX}`;
}

export async function listForms(input: unknown = {}): Promise<FormListResult> {
  const { status, search, page, pageSize } = listFormsSchema.parse(input);
  const filters: Prisma.FormWhereInput[] = [];

  if (status !== "all") {
    filters.push({ status });
  }

  if (search) {
    filters.push({
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { area: { contains: search, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.FormWhereInput | undefined =
    filters.length > 0 ? { AND: filters } : undefined;
  const db = tenantDb();
  const [items, total] = await Promise.all([
    db.form.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.form.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export async function getForm(formId: unknown): Promise<FormWithLatestVersion> {
  const id = parseFormId(formId);
  const db = tenantDb();
  const form = await db.form.findFirst({ where: { id } });

  if (!form) {
    throw new FormNotFoundError();
  }

  const latestVersion = await db.formVersion.findFirst({
    where: { formId: id },
    orderBy: [{ version: "desc" }, { id: "desc" }],
  });

  return { ...form, latestVersion };
}

export async function listFormVersions(
  formId: unknown,
): Promise<FormVersion[]> {
  const id = parseFormId(formId);
  const db = tenantDb();
  const form = await db.form.findFirst({
    where: { id },
    select: { id: true },
  });

  if (!form) {
    throw new FormNotFoundError();
  }

  return db.formVersion.findMany({
    where: { formId: id },
    orderBy: [{ version: "desc" }, { id: "desc" }],
  });
}

export async function createForm(input: unknown): Promise<Form> {
  const data = createFormSchema.parse(input);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const created = await tx.form.create({
      data: {
        name: data.name,
        description: data.description,
        area: data.area,
        status: "RASCUNHO",
        currentVersion: 0,
        draftDefinition: toStoredDefinition(data.definition),
      },
    } as unknown as Prisma.FormCreateArgs);

    await recordAudit(
      {
        entityType: "form",
        entityId: created.id,
        action: "form.created",
        changedFields: diffChangedFields(null, {
          name: data.name,
          description: data.description,
          area: data.area,
        }),
      },
      tx,
    );

    return created;
  });
}

export async function updateDraft(
  formId: unknown,
  input: unknown,
): Promise<Form> {
  const id = parseFormId(formId);
  const data = updateFormDraftSchema.parse(input);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.form.findFirst({ where: { id } });

    if (!existing) {
      throw new FormNotFoundError();
    }

    if (isArchivedForm(existing)) {
      throw new FormArchivedError();
    }

    const nextStatus =
      existing.status === "PUBLICADO" ? "RASCUNHO" : existing.status;
    const nextHeader = {
      name: data.name,
      description: data.description,
      area: data.area,
      status: nextStatus,
    };

    try {
      const updated = await tx.form.update({
        where: { id },
        data: {
          name: data.name,
          description: data.description,
          area: data.area,
          status: nextStatus,
          draftDefinition: toStoredDefinition(data.definition),
        },
      });

      await recordAudit(
        {
          entityType: "form",
          entityId: id,
          action: "form.updated",
          changedFields: diffChangedFields(
            {
              ...toHeaderSnapshot(existing),
              status: existing.status,
            },
            nextHeader,
          ),
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new FormNotFoundError();
      }

      throw error;
    }
  });
}

export async function publishForm(
  formId: unknown,
): Promise<FormWithLatestVersion> {
  assertCanManageForm();
  const id = parseFormId(formId);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.form.findFirst({ where: { id } });

    if (!existing) {
      throw new FormNotFoundError();
    }

    if (isArchivedForm(existing)) {
      throw new FormArchivedError();
    }

    if (existing.status === "PUBLICADO") {
      throw new FormAlreadyPublishedError();
    }

    const definition = parseStoredDefinition(existing.draftDefinition);

    if (definition.fields.length === 0) {
      throw new FormWithoutFieldsError();
    }

    const context = requireAuthenticatedTenantContext();
    const nextVersion = existing.currentVersion + 1;
    const publishedAt = new Date();

    try {
      const version = await tx.formVersion.create({
        data: {
          formId: existing.id,
          version: nextVersion,
          definition: toStoredDefinition(definition),
          publishedAt,
          publishedByUserId: context.userId,
        },
      } as unknown as Prisma.FormVersionCreateArgs);

      const updated = await tx.form.update({
        where: { id: existing.id },
        data: {
          status: "PUBLICADO",
          currentVersion: nextVersion,
          draftDefinition: toStoredDefinition(definition),
        },
      });

      await recordAudit(
        {
          entityType: "form",
          entityId: id,
          action: "form.published",
          changedFields: diffChangedFields(
            {
              ...toHeaderSnapshot(existing),
              status: existing.status,
            },
            {
              ...toHeaderSnapshot(existing),
              status: "PUBLICADO",
            },
          ),
        },
        tx,
      );

      return { ...updated, latestVersion: version };
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2002")) {
        throw new FormAlreadyPublishedError();
      }

      if (hasPrismaErrorCode(error, "P2025")) {
        throw new FormNotFoundError();
      }

      throw error;
    }
  });
}

export async function archiveForm(formId: unknown): Promise<Form> {
  assertCanManageForm();
  const id = parseFormId(formId);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.form.findFirst({ where: { id } });

    if (!existing) {
      throw new FormNotFoundError();
    }

    if (isArchivedForm(existing)) {
      return existing;
    }

    const nextData = {
      status: "ARQUIVADO" as const,
      archivedAt: existing.archivedAt ?? new Date(),
    };

    try {
      const updated = await tx.form.update({
        where: { id },
        data: nextData,
      });

      await recordAudit(
        {
          entityType: "form",
          entityId: id,
          action: "form.archived",
          changedFields: diffChangedFields(
            {
              ...toHeaderSnapshot(existing),
              status: existing.status,
            },
            {
              ...toHeaderSnapshot(existing),
              status: "ARQUIVADO",
            },
          ),
        },
        tx,
      );

      return updated;
    } catch (error) {
      if (hasPrismaErrorCode(error, "P2025")) {
        throw new FormNotFoundError();
      }

      throw error;
    }
  });
}

export async function duplicateForm(formId: unknown): Promise<Form> {
  const id = parseFormId(formId);
  const db = tenantDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.form.findFirst({ where: { id } });

    if (!existing) {
      throw new FormNotFoundError();
    }

    const definition = parseStoredDefinition(existing.draftDefinition);
    const name = duplicatedFormName(existing.name);

    const created = await tx.form.create({
      data: {
        name,
        description: existing.description,
        area: existing.area,
        status: "RASCUNHO",
        currentVersion: 0,
        draftDefinition: toStoredDefinition(definition),
      },
    } as unknown as Prisma.FormCreateArgs);

    await recordAudit(
      {
        entityType: "form",
        entityId: created.id,
        action: "form.created",
        changedFields: diffChangedFields(null, {
          name,
          description: existing.description,
          area: existing.area,
        }),
      },
      tx,
    );

    return created;
  });
}
