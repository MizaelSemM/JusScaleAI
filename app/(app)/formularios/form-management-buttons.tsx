"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { FormStatus } from "@/lib/generated/prisma/enums";
import {
  archiveFormAction,
  duplicateFormAction,
  publishFormAction,
} from "./actions";

export function FormManagementButtons({
  formId,
  organizationId,
  status,
  canManage,
}: {
  formId: string;
  organizationId: string;
  status: FormStatus;
  canManage: boolean;
}) {
  const [publishState, publishAction, publishPending] = useActionState(
    publishFormAction,
    {},
  );
  const [archiveState, archiveAction, archivePending] = useActionState(
    archiveFormAction,
    {},
  );
  const [duplicateState, duplicateAction, duplicatePending] = useActionState(
    duplicateFormAction,
    {},
  );
  const errors = [
    publishState.error,
    archiveState.error,
    duplicateState.error,
  ].filter((message): message is string => Boolean(message));
  const isArchived = status === "ARQUIVADO";

  return (
    <div className="flex flex-col items-start gap-2 md:items-end">
      <div className="flex flex-wrap gap-2">
        {canManage && status === "RASCUNHO" ? (
          <form action={publishAction}>
            <input type="hidden" name="formId" value={formId} />
            <input type="hidden" name="org" value={organizationId} />
            <Button type="submit" disabled={publishPending}>
              {publishPending ? "Publicando..." : "Publicar formulário"}
            </Button>
          </form>
        ) : null}
        {canManage && !isArchived ? (
          <form action={archiveAction}>
            <input type="hidden" name="formId" value={formId} />
            <input type="hidden" name="org" value={organizationId} />
            <Button
              type="submit"
              variant="destructive"
              disabled={archivePending}
            >
              {archivePending ? "Arquivando..." : "Arquivar formulário"}
            </Button>
          </form>
        ) : null}
        <form action={duplicateAction}>
          <input type="hidden" name="formId" value={formId} />
          <input type="hidden" name="org" value={organizationId} />
          <Button type="submit" variant="outline" disabled={duplicatePending}>
            {duplicatePending ? "Duplicando..." : "Duplicar"}
          </Button>
        </form>
      </div>
      {errors.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col gap-1 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
