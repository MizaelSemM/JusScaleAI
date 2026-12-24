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
import type { PersonType } from "@/lib/generated/prisma/enums";
import type { ClientFormState, ClientFormValues } from "./form-types";

type ClientFormAction = (
  state: ClientFormState,
  formData: FormData,
) => Promise<ClientFormState>;

const EMPTY_VALUES: ClientFormValues = {
  personType: "FISICA",
  name: "",
  email: "",
  phone: "",
  document: "",
  notes: "",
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

export function ClientForm({
  action,
  defaultValues,
  organizationId,
  clientId,
  submitLabel,
  cancelHref,
  title,
  description,
}: {
  action: ClientFormAction;
  defaultValues?: Partial<ClientFormValues>;
  organizationId: string;
  clientId?: string;
  submitLabel: string;
  cancelHref: string;
  title: string;
  description: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const [values, setValues] = useState<ClientFormValues>(() => ({
    ...EMPTY_VALUES,
    ...defaultValues,
  }));
  const isPessoaFisica = values.personType === "FISICA";

  function updateField<Field extends keyof ClientFormValues>(
    field: Field,
    value: ClientFormValues[Field],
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
          {clientId ? (
            <input type="hidden" name="clientId" value={clientId} />
          ) : null}

          {state.error ? (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="personType">Tipo de pessoa</Label>
            <select
              id="personType"
              name="personType"
              value={values.personType}
              onChange={(event) =>
                updateField("personType", event.target.value as PersonType)
              }
              aria-invalid={state.fieldErrors?.personType ? true : undefined}
              aria-describedby={
                state.fieldErrors?.personType ? "personType-error" : undefined
              }
              className={FIELD_CLASS}
            >
              <option value="FISICA">Pessoa física</option>
              <option value="JURIDICA">Pessoa jurídica</option>
            </select>
            <FieldError
              id="personType-error"
              message={state.fieldErrors?.personType?.[0]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="name">
              {isPessoaFisica ? "Nome completo" : "Razão social"}
            </Label>
            <Input
              id="name"
              name="name"
              value={values.name}
              onChange={(event) => updateField("name", event.target.value)}
              autoComplete="name"
              maxLength={200}
              aria-invalid={state.fieldErrors?.name ? true : undefined}
              aria-describedby={
                state.fieldErrors?.name ? "name-error" : undefined
              }
            />
            <FieldError
              id="name-error"
              message={state.fieldErrors?.name?.[0]}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="document">
              {isPessoaFisica ? "CPF" : "CNPJ"}{" "}
              <span className="font-normal text-muted-foreground">
                (opcional)
              </span>
            </Label>
            <Input
              id="document"
              name="document"
              value={values.document}
              onChange={(event) => updateField("document", event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder={
                isPessoaFisica ? "000.000.000-00" : "00.000.000/0000-00"
              }
              aria-invalid={state.fieldErrors?.document ? true : undefined}
              aria-describedby={
                state.fieldErrors?.document ? "document-error" : undefined
              }
            />
            <FieldError
              id="document-error"
              message={state.fieldErrors?.document?.[0]}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">
                E-mail{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                value={values.email}
                onChange={(event) => updateField("email", event.target.value)}
                autoComplete="email"
                maxLength={254}
                aria-invalid={state.fieldErrors?.email ? true : undefined}
                aria-describedby={
                  state.fieldErrors?.email ? "email-error" : undefined
                }
              />
              <FieldError
                id="email-error"
                message={state.fieldErrors?.email?.[0]}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="phone">
                Telefone{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                value={values.phone}
                onChange={(event) => updateField("phone", event.target.value)}
                autoComplete="tel"
                maxLength={30}
                placeholder="(11) 91234-5678"
                aria-invalid={state.fieldErrors?.phone ? true : undefined}
                aria-describedby={
                  state.fieldErrors?.phone ? "phone-error" : undefined
                }
              />
              <FieldError
                id="phone-error"
                message={state.fieldErrors?.phone?.[0]}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="notes">
              Observações{" "}
              <span className="font-normal text-muted-foreground">
                (opcional)
              </span>
            </Label>
            <textarea
              id="notes"
              name="notes"
              value={values.notes}
              onChange={(event) => updateField("notes", event.target.value)}
              rows={4}
              maxLength={2000}
              aria-invalid={state.fieldErrors?.notes ? true : undefined}
              aria-describedby={
                state.fieldErrors?.notes ? "notes-error" : undefined
              }
              className={FIELD_CLASS}
            />
            <FieldError
              id="notes-error"
              message={state.fieldErrors?.notes?.[0]}
            />
          </div>
        </CardContent>
        <CardFooter className="mt-4 flex flex-wrap justify-end gap-2">
          <Button asChild type="button" variant="outline">
            <Link href={cancelHref}>Cancelar</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Salvando..." : submitLabel}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
