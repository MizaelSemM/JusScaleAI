"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withAdmin, withSession } from "@/lib/access";
import { buildPath } from "@/lib/navigation";
import {
  createFormSchema,
  formIdSchema,
  updateFormDraftSchema,
} from "@/lib/schemas/form";
import type { AuthContext } from "@/lib/session";
import { DomainError } from "@/server/errors";
import {
  archiveForm,
  createForm,
  duplicateForm,
  publishForm,
  updateDraft,
} from "@/server/services/forms";
import type { FormFormState, FormManagementState } from "./form-types";

function getOrganizationHint(formData: FormData): string | undefined {
  const value = formData.get("org");
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function activeOrganizationId(context: AuthContext): string {
  if (!context.organization) {
    throw new Error("Organização ativa ausente no contexto.");
  }

  return context.organization.id;
}

function parseDefinitionField(formData: FormData): unknown {
  const raw = formData.get("definition");

  if (typeof raw !== "string") {
    return null;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function readFormFormData(formData: FormData) {
  return {
    name: formData.get("name"),
    description: formData.get("description"),
    area: formData.get("area"),
    definition: parseDefinitionField(formData),
  };
}

function toFormState(error: z.ZodError): FormFormState {
  const fieldErrors: Record<string, string[] | undefined> = {};

  for (const issue of error.issues) {
    const field = issue.path[0];

    if (typeof field === "string") {
      fieldErrors[field] ??= [];
      fieldErrors[field].push(issue.message);
    }
  }

  return {
    error: "Verifique os campos destacados.",
    fieldErrors: {
      name: fieldErrors.name,
      description: fieldErrors.description,
      area: fieldErrors.area,
      definition: fieldErrors.definition,
    },
  };
}

export async function createFormAction(
  _previousState: FormFormState,
  formData: FormData,
): Promise<FormFormState> {
  const parsed = createFormSchema.safeParse(readFormFormData(formData));

  if (!parsed.success) {
    return toFormState(parsed.error);
  }

  let created: { id: string; organizationId: string };

  try {
    created = await withSession(
      async (context) => {
        const form = await createForm(parsed.data);
        return {
          id: form.id,
          organizationId: activeOrganizationId(context),
        };
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  revalidatePath("/formularios");
  redirect(
    buildPath(`/formularios/${created.id}`, { org: created.organizationId }),
  );
}

export async function updateFormAction(
  _previousState: FormFormState,
  formData: FormData,
): Promise<FormFormState> {
  const formIdParsed = formIdSchema.safeParse(formData.get("formId"));

  if (!formIdParsed.success) {
    return { error: "Formulário não encontrado." };
  }

  const parsed = updateFormDraftSchema.safeParse(readFormFormData(formData));

  if (!parsed.success) {
    return toFormState(parsed.error);
  }

  const formId = formIdParsed.data;
  let organizationId: string;

  try {
    organizationId = await withSession(
      async (context) => {
        await updateDraft(formId, parsed.data);
        revalidatePath("/formularios");
        revalidatePath(`/formularios/${formId}`);
        return activeOrganizationId(context);
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  redirect(buildPath(`/formularios/${formId}`, { org: organizationId }));
}

export async function publishFormAction(
  _previousState: FormManagementState,
  formData: FormData,
): Promise<FormManagementState> {
  const formIdParsed = formIdSchema.safeParse(formData.get("formId"));

  if (!formIdParsed.success) {
    return { error: "Formulário não encontrado." };
  }

  const formId = formIdParsed.data;
  let organizationId: string;

  try {
    organizationId = await withAdmin(
      async (context) => {
        await publishForm(formId);
        revalidatePath("/formularios");
        revalidatePath(`/formularios/${formId}`);
        return activeOrganizationId(context);
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  redirect(buildPath(`/formularios/${formId}`, { org: organizationId }));
}

export async function archiveFormAction(
  _previousState: FormManagementState,
  formData: FormData,
): Promise<FormManagementState> {
  const formIdParsed = formIdSchema.safeParse(formData.get("formId"));

  if (!formIdParsed.success) {
    return { error: "Formulário não encontrado." };
  }

  const formId = formIdParsed.data;
  let organizationId: string;

  try {
    organizationId = await withAdmin(
      async (context) => {
        await archiveForm(formId);
        revalidatePath("/formularios");
        revalidatePath(`/formularios/${formId}`);
        return activeOrganizationId(context);
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  redirect(buildPath(`/formularios/${formId}`, { org: organizationId }));
}

export async function duplicateFormAction(
  _previousState: FormManagementState,
  formData: FormData,
): Promise<FormManagementState> {
  const formIdParsed = formIdSchema.safeParse(formData.get("formId"));

  if (!formIdParsed.success) {
    return { error: "Formulário não encontrado." };
  }

  let created: { id: string; organizationId: string };

  try {
    created = await withSession(
      async (context) => {
        const form = await duplicateForm(formIdParsed.data);
        revalidatePath("/formularios");
        return {
          id: form.id,
          organizationId: activeOrganizationId(context),
        };
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  redirect(
    buildPath(`/formularios/${created.id}`, { org: created.organizationId }),
  );
}
