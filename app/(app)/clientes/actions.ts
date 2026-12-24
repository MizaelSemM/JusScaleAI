"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withAdmin, withSession } from "@/lib/access";
import { buildPath } from "@/lib/navigation";
import { clientFormSchema, clientIdSchema } from "@/lib/schemas/client";
import type { AuthContext } from "@/lib/session";
import {
  ClientDocumentInUseError,
  ClientNotFoundError,
  DomainError,
} from "@/server/errors";
import {
  archiveClient,
  createClient,
  restoreClient,
  updateClient,
} from "@/server/services/clients";
import type { ClientFormState } from "./form-types";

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

function readClientFormData(formData: FormData) {
  return {
    personType: formData.get("personType"),
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    document: formData.get("document"),
    notes: formData.get("notes"),
  };
}

function toFormState(error: z.ZodError): ClientFormState {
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
      personType: fieldErrors.personType,
      name: fieldErrors.name,
      email: fieldErrors.email,
      phone: fieldErrors.phone,
      document: fieldErrors.document,
      notes: fieldErrors.notes,
    },
  };
}

export async function createClientAction(
  _previousState: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const parsed = clientFormSchema.safeParse(readClientFormData(formData));

  if (!parsed.success) {
    return toFormState(parsed.error);
  }

  let created: { id: string; organizationId: string };

  try {
    created = await withSession(
      async (context) => {
        const client = await createClient(parsed.data);
        return {
          id: client.id,
          organizationId: activeOrganizationId(context),
        };
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof ClientDocumentInUseError) {
      return { fieldErrors: { document: [error.message] } };
    }

    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  revalidatePath("/clientes");
  redirect(
    buildPath(`/clientes/${created.id}`, { org: created.organizationId }),
  );
}

export async function updateClientAction(
  _previousState: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const clientIdParsed = clientIdSchema.safeParse(formData.get("clientId"));

  if (!clientIdParsed.success) {
    return { error: new ClientNotFoundError().message };
  }

  const parsed = clientFormSchema.safeParse(readClientFormData(formData));

  if (!parsed.success) {
    return toFormState(parsed.error);
  }

  const clientId = clientIdParsed.data;
  let organizationId: string;

  try {
    organizationId = await withSession(
      async (context) => {
        await updateClient(clientId, parsed.data);
        return activeOrganizationId(context);
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof ClientDocumentInUseError) {
      return { fieldErrors: { document: [error.message] } };
    }

    if (error instanceof DomainError) {
      return { error: error.message };
    }

    throw error;
  }

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${clientId}`);
  redirect(buildPath(`/clientes/${clientId}`, { org: organizationId }));
}

export async function archiveClientAction(formData: FormData): Promise<void> {
  const clientIdParsed = clientIdSchema.safeParse(formData.get("clientId"));

  if (!clientIdParsed.success) {
    redirect(buildPath("/clientes", { org: getOrganizationHint(formData) }));
  }

  const clientId = clientIdParsed.data;
  const organizationId = await withAdmin(
    async (context) => {
      await archiveClient(clientId);
      return activeOrganizationId(context);
    },
    { organizationId: getOrganizationHint(formData) },
  );

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${clientId}`);
  redirect(buildPath("/clientes", { org: organizationId }));
}

export async function restoreClientAction(formData: FormData): Promise<void> {
  const clientIdParsed = clientIdSchema.safeParse(formData.get("clientId"));

  if (!clientIdParsed.success) {
    redirect(buildPath("/clientes", { org: getOrganizationHint(formData) }));
  }

  const clientId = clientIdParsed.data;
  const organizationId = await withAdmin(
    async (context) => {
      await restoreClient(clientId);
      return activeOrganizationId(context);
    },
    { organizationId: getOrganizationHint(formData) },
  );

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${clientId}`);
  redirect(buildPath("/clientes", { org: organizationId }));
}
