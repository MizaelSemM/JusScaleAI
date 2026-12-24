"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withAdmin, withSession } from "@/lib/access";
import { buildPath } from "@/lib/navigation";
import {
  createMatterSchema,
  matterIdSchema,
  matterStatusSchema,
  updateMatterSchema,
} from "@/lib/schemas/matter";
import type { AuthContext } from "@/lib/session";
import { DomainError } from "@/server/errors";
import {
  archiveMatter,
  changeStatus,
  createMatter,
  updateMatter,
} from "@/server/services/matters";
import type { MatterFormState, MatterStatusFormState } from "./form-types";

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

function readMatterFormData(formData: FormData) {
  return {
    clientId: formData.get("clientId"),
    title: formData.get("title"),
    description: formData.get("description"),
    area: formData.get("area"),
  };
}

function toFormState(error: z.ZodError): MatterFormState {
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
      clientId: fieldErrors.clientId,
      title: fieldErrors.title,
      description: fieldErrors.description,
      area: fieldErrors.area,
    },
  };
}

export async function createMatterAction(
  _previousState: MatterFormState,
  formData: FormData,
): Promise<MatterFormState> {
  const parsed = createMatterSchema.safeParse(readMatterFormData(formData));

  if (!parsed.success) {
    return toFormState(parsed.error);
  }

  let created: { id: string; clientId: string; organizationId: string };

  try {
    created = await withSession(
      async (context) => {
        const matter = await createMatter(parsed.data);
        return {
          id: matter.id,
          clientId: matter.clientId,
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

  revalidatePath("/atendimentos");
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${created.clientId}`);
  redirect(
    buildPath(`/atendimentos/${created.id}`, { org: created.organizationId }),
  );
}

export async function updateMatterAction(
  _previousState: MatterFormState,
  formData: FormData,
): Promise<MatterFormState> {
  const matterIdParsed = matterIdSchema.safeParse(formData.get("matterId"));

  if (!matterIdParsed.success) {
    return { error: "Atendimento não encontrado." };
  }

  const parsed = updateMatterSchema.safeParse(readMatterFormData(formData));

  if (!parsed.success) {
    return toFormState(parsed.error);
  }

  const matterId = matterIdParsed.data;
  let organizationId: string;

  try {
    organizationId = await withSession(
      async (context) => {
        const matter = await updateMatter(matterId, parsed.data);
        revalidatePath("/atendimentos");
        revalidatePath(`/atendimentos/${matterId}`);
        revalidatePath(`/clientes/${matter.clientId}`);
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

  redirect(buildPath(`/atendimentos/${matterId}`, { org: organizationId }));
}

export async function changeMatterStatusAction(
  _previousState: MatterStatusFormState,
  formData: FormData,
): Promise<MatterStatusFormState> {
  const matterIdParsed = matterIdSchema.safeParse(formData.get("matterId"));
  const statusParsed = matterStatusSchema.safeParse(formData.get("status"));

  if (!matterIdParsed.success || !statusParsed.success) {
    return { error: "Status do atendimento inválido." };
  }

  const matterId = matterIdParsed.data;
  let organizationId: string;

  try {
    organizationId = await withSession(
      async (context) => {
        const matter = await changeStatus(matterId, statusParsed.data);
        revalidatePath("/atendimentos");
        revalidatePath(`/atendimentos/${matterId}`);
        revalidatePath(`/clientes/${matter.clientId}`);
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

  redirect(buildPath(`/atendimentos/${matterId}`, { org: organizationId }));
}

export async function archiveMatterAction(formData: FormData): Promise<void> {
  const matterIdParsed = matterIdSchema.safeParse(formData.get("matterId"));

  if (!matterIdParsed.success) {
    redirect(
      buildPath("/atendimentos", { org: getOrganizationHint(formData) }),
    );
  }

  const matterId = matterIdParsed.data;
  const archived = await withAdmin(
    async (context) => {
      const matter = await archiveMatter(matterId);
      return {
        clientId: matter.clientId,
        organizationId: activeOrganizationId(context),
      };
    },
    { organizationId: getOrganizationHint(formData) },
  );

  revalidatePath("/atendimentos");
  revalidatePath(`/atendimentos/${matterId}`);
  revalidatePath(`/clientes/${archived.clientId}`);
  redirect(
    buildPath(`/atendimentos/${matterId}`, {
      org: archived.organizationId,
    }),
  );
}
