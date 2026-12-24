"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withSession } from "@/lib/access";
import { DomainError } from "@/server/errors";
import {
  createCollectionLink,
  revokeCollectionLink,
} from "@/server/services/collection-links";
import type { CollectionFormState } from "./collection-types";

function getOrganizationHint(formData: FormData): string | undefined {
  const value = formData.get("org");
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function toFormState(error: z.ZodError): CollectionFormState {
  const messages = error.issues.map((issue) => issue.message);
  return { error: messages[0] ?? "Verifique os dados informados." };
}

/**
 * Cria o link. O token completo é devolvido APENAS no estado da action,
 * exibido uma única vez ao advogado; nunca é gravado em claro nem vai para URL.
 */
export async function createCollectionLinkAction(
  _previousState: CollectionFormState,
  formData: FormData,
): Promise<CollectionFormState> {
  try {
    return await withSession(
      async () => {
        const created = await createCollectionLink({
          matterId: formData.get("matterId"),
          formVersionId: formData.get("formVersionId"),
          expiresInDays: formData.get("expiresInDays"),
        });

        revalidatePath("/atendimentos");

        return {
          token: created.token,
          formName: created.link.formVersion.form.name,
          expiresAt: created.link.expiresAt,
        };
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    if (error instanceof z.ZodError) {
      return toFormState(error);
    }

    throw error;
  }
}

export async function revokeCollectionLinkAction(
  _previousState: CollectionFormState,
  formData: FormData,
): Promise<CollectionFormState> {
  try {
    await withSession(
      async () => {
        await revokeCollectionLink({ linkId: formData.get("linkId") });
        revalidatePath("/atendimentos");
      },
      { organizationId: getOrganizationHint(formData) },
    );
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    if (error instanceof z.ZodError) {
      return toFormState(error);
    }

    throw error;
  }

  return {};
}
