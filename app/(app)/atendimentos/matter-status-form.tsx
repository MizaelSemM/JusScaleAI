"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  MATTER_STATUS_LABELS,
  type MatterStatusValue,
} from "@/lib/matter-status";
import type { MatterStatusFormState } from "./form-types";

type MatterStatusFormAction = (
  state: MatterStatusFormState,
  formData: FormData,
) => Promise<MatterStatusFormState>;

const FIELD_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:w-52 dark:bg-input/30";

export function MatterStatusForm({
  action,
  matterId,
  organizationId,
  allowedStatuses,
}: {
  action: MatterStatusFormAction;
  matterId: string;
  organizationId: string;
  allowedStatuses: readonly MatterStatusValue[];
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const [status, setStatus] = useState<MatterStatusValue>(
    allowedStatuses[0] ?? "EM_ANDAMENTO",
  );

  if (allowedStatuses.length === 0) {
    return null;
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="matterId" value={matterId} />
      <input type="hidden" name="org" value={organizationId} />

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="status">Próximo status</Label>
          <select
            id="status"
            name="status"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as MatterStatusValue)
            }
            className={FIELD_CLASS}
          >
            {allowedStatuses.map((nextStatus) => (
              <option key={nextStatus} value={nextStatus}>
                {MATTER_STATUS_LABELS[nextStatus]}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Atualizando..." : "Atualizar status"}
        </Button>
      </div>
    </form>
  );
}
