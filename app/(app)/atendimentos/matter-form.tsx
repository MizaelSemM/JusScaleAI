"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MatterFormState, MatterFormValues } from "./form-types";

type MatterFormAction = (
  state: MatterFormState,
  formData: FormData,
) => Promise<MatterFormState>;

type ClientOption = {
  id: string;
  name: string;
  archivedAt?: Date | null;
};

const EMPTY_VALUES: MatterFormValues = {
  clientId: "",
  title: "",
  description: "",
  area: "",
};

const FIELD_CLASS =
  "min-h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function MatterForm({
  action,
  defaultValues,
  organizationId,
  matterId,
  fixedClient,
  clientOptions = [],
  submitLabel,
  cancelHref,
  title,
  description,
}: {
  action: MatterFormAction;
  defaultValues?: Partial<MatterFormValues>;
  organizationId: string;
  matterId?: string;
  fixedClient?: { id: string; name: string };
  clientOptions?: ClientOption[];
  submitLabel: string;
  cancelHref: string;
  title: string;
  description: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const [values, setValues] = useState<MatterFormValues>(() => ({
    ...EMPTY_VALUES,
    clientId: fixedClient?.id ?? clientOptions[0]?.id ?? "",
    ...defaultValues,
  }));

  function updateField<Field extends keyof MatterFormValues>(
    field: Field,
    value: MatterFormValues[Field],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <form action={formAction} noValidate className="flex flex-col">
        <CardContent className="flex flex-col gap-4">
          <input type="hidden" name="org" value={organizationId} />
          {matterId ? (
            <input type="hidden" name="matterId" value={matterId} />
          ) : null}

          {state.error ? (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          ) : null}

          {fixedClient ? (
            <input type="hidden" name="clientId" value={fixedClient.id} />
          ) : null}

          {!matterId && !fixedClient ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="clientId">Cliente</Label>
              <select
                id="clientId"
                name="clientId"
                value={values.clientId}
                onChange={(event) =>
                  updateField("clientId", event.target.value)
                }
                aria-invalid={state.fieldErrors?.clientId ? true : undefined}
                aria-describedby={
                  state.fieldErrors?.clientId ? "clientId-error" : undefined
                }
                className={FIELD_CLASS}
              >
                {clientOptions.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                    {client.archivedAt ? " (arquivado)" : ""}
                  </option>
                ))}
              </select>
              <FieldError
                id="clientId-error"
                message={state.fieldErrors?.clientId?.[0]}
              />
            </div>
          ) : fixedClient ? (
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">Cliente</p>
              <p className="font-medium">{fixedClient.name}</p>
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="title">Título do atendimento</Label>
            <Input
              id="title"
              name="title"
              value={values.title}
              onChange={(event) => updateField("title", event.target.value)}
              maxLength={200}
              placeholder="Ex.: Revisão de contrato"
              aria-invalid={state.fieldErrors?.title ? true : undefined}
              aria-describedby={
                state.fieldErrors?.title ? "title-error" : undefined
              }
            />
            <FieldError
              id="title-error"
              message={state.fieldErrors?.title?.[0]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="area">
              Área{" "}
              <span className="font-normal text-muted-foreground">
                (opcional)
              </span>
            </Label>
            <Input
              id="area"
              name="area"
              value={values.area}
              onChange={(event) => updateField("area", event.target.value)}
              maxLength={100}
              placeholder="Ex.: Previdenciário, Trabalhista"
              aria-invalid={state.fieldErrors?.area ? true : undefined}
              aria-describedby={
                state.fieldErrors?.area ? "area-error" : undefined
              }
            />
            <FieldError
              id="area-error"
              message={state.fieldErrors?.area?.[0]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="description">
              Descrição{" "}
              <span className="font-normal text-muted-foreground">
                (opcional)
              </span>
            </Label>
            <textarea
              id="description"
              name="description"
              value={values.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              rows={5}
              maxLength={4000}
              aria-invalid={state.fieldErrors?.description ? true : undefined}
              aria-describedby={
                state.fieldErrors?.description ? "description-error" : undefined
              }
              className={FIELD_CLASS}
            />
            <FieldError
              id="description-error"
              message={state.fieldErrors?.description?.[0]}
            />
          </div>
        </CardContent>
        <CardFooter className="mt-4 flex flex-wrap justify-end gap-2">
          <Button asChild type="button" variant="outline">
            <Link href={cancelHref}>Cancelar</Link>
          </Button>
          <Button
            type="submit"
            disabled={
              isPending ||
              (!matterId && !fixedClient && clientOptions.length === 0)
            }
          >
            {isPending ? "Salvando..." : submitLabel}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
