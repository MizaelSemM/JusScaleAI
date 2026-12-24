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
import {
  FORM_FIELD_HELP_TEXT_MAX_LENGTH,
  FORM_FIELD_LABEL_MAX_LENGTH,
  FORM_FIELD_MAX_OPTIONS,
  FORM_FIELD_MIN_OPTIONS,
  FORM_FIELD_OPTION_LABEL_MAX_LENGTH,
  FORM_FIELD_TYPES,
  FORM_FIELD_TYPE_LABELS,
  FORM_FIELD_TYPE_RULES,
  FORM_MAX_FIELDS,
  type FormDefinition,
  type FormFieldDefinition,
  type FormFieldOption,
  type FormFieldType,
} from "@/lib/forms/field-types";
import type { FormEditorValues, FormFormState } from "./form-types";
import { FormPreview } from "./form-preview";

type FormEditorAction = (
  state: FormFormState,
  formData: FormData,
) => Promise<FormFormState>;

type EditableField = {
  id: string;
  type: FormFieldType;
  label: string;
  helpText: string;
  required: boolean;
  options: FormFieldOption[];
};

const FIELD_CLASS =
  "min-h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

const NAME_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 4000;
const AREA_MAX_LENGTH = 100;

function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function createDefaultOptions(): FormFieldOption[] {
  return [
    { id: generateId("opcao"), label: "Opção 1" },
    { id: generateId("opcao"), label: "Opção 2" },
  ];
}

function toEditableFields(
  definition: FormDefinition | undefined,
): EditableField[] {
  if (!definition) {
    return [];
  }

  return [...definition.fields]
    .sort((first, second) => first.order - second.order)
    .map((field) => ({
      id: field.id,
      type: field.type,
      label: field.label,
      helpText: field.helpText ?? "",
      required: field.required,
      options: field.options
        ? field.options.map((option) => ({ ...option }))
        : [],
    }));
}

function toDefinitionFields(fields: EditableField[]): FormFieldDefinition[] {
  return fields.map((field, index) => {
    const rule = FORM_FIELD_TYPE_RULES[field.type];
    const helpText = field.helpText.trim();

    return {
      id: field.id,
      type: field.type,
      label: field.label,
      helpText: helpText.length > 0 ? helpText : null,
      required: field.required,
      order: index,
      ...(rule.requiresOptions
        ? {
            options: field.options.map((option) => ({
              id: option.id,
              label: option.label,
            })),
          }
        : {}),
    };
  });
}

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

export function FormEditor({
  action,
  defaultValues,
  organizationId,
  formId,
  submitLabel,
  cancelHref,
  title,
  description,
}: {
  action: FormEditorAction;
  defaultValues?: Partial<FormEditorValues>;
  organizationId: string;
  formId?: string;
  submitLabel: string;
  cancelHref: string;
  title: string;
  description: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const [header, setHeader] = useState({
    name: defaultValues?.name ?? "",
    description: defaultValues?.description ?? "",
    area: defaultValues?.area ?? "",
  });
  const [fields, setFields] = useState<EditableField[]>(() =>
    toEditableFields(defaultValues?.definition),
  );

  const definitionFields = toDefinitionFields(fields);
  const previewDefinition: FormDefinition = { fields: definitionFields };
  const definitionJson = JSON.stringify({ fields: definitionFields });

  function updateHeader(field: keyof typeof header, value: string) {
    setHeader((current) => ({ ...current, [field]: value }));
  }

  function updateField(fieldId: string, patch: Partial<EditableField>) {
    setFields((current) =>
      current.map((field) =>
        field.id === fieldId ? { ...field, ...patch } : field,
      ),
    );
  }

  function changeFieldType(fieldId: string, type: FormFieldType) {
    setFields((current) =>
      current.map((field) => {
        if (field.id !== fieldId) {
          return field;
        }

        if (!FORM_FIELD_TYPE_RULES[type].requiresOptions) {
          return { ...field, type, options: [] };
        }

        return {
          ...field,
          type,
          options:
            field.options.length >= FORM_FIELD_MIN_OPTIONS
              ? field.options
              : createDefaultOptions(),
        };
      }),
    );
  }

  function addField() {
    setFields((current) => {
      if (current.length >= FORM_MAX_FIELDS) {
        return current;
      }

      return [
        ...current,
        {
          id: generateId("campo"),
          type: "TEXTO_CURTO",
          label: "Novo campo",
          helpText: "",
          required: false,
          options: [],
        },
      ];
    });
  }

  function removeField(fieldId: string) {
    setFields((current) => current.filter((field) => field.id !== fieldId));
  }

  function moveField(index: number, direction: -1 | 1) {
    setFields((current) => {
      const target = index + direction;

      if (target < 0 || target >= current.length) {
        return current;
      }

      const next = [...current];
      const currentField = next[index];
      const targetField = next[target];

      if (!currentField || !targetField) {
        return current;
      }

      next[index] = targetField;
      next[target] = currentField;
      return next;
    });
  }

  function addOption(fieldId: string) {
    setFields((current) =>
      current.map((field) => {
        if (
          field.id !== fieldId ||
          field.options.length >= FORM_FIELD_MAX_OPTIONS
        ) {
          return field;
        }

        return {
          ...field,
          options: [
            ...field.options,
            {
              id: generateId("opcao"),
              label: `Opção ${field.options.length + 1}`,
            },
          ],
        };
      }),
    );
  }

  function updateOption(fieldId: string, optionId: string, label: string) {
    setFields((current) =>
      current.map((field) =>
        field.id === fieldId
          ? {
              ...field,
              options: field.options.map((option) =>
                option.id === optionId ? { ...option, label } : option,
              ),
            }
          : field,
      ),
    );
  }

  function removeOption(fieldId: string, optionId: string) {
    setFields((current) =>
      current.map((field) => {
        if (
          field.id !== fieldId ||
          field.options.length <= FORM_FIELD_MIN_OPTIONS
        ) {
          return field;
        }

        return {
          ...field,
          options: field.options.filter((option) => option.id !== optionId),
        };
      }),
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <form action={formAction} noValidate className="flex flex-col">
        <CardContent className="flex flex-col gap-6">
          <input type="hidden" name="org" value={organizationId} />
          {formId ? <input type="hidden" name="formId" value={formId} /> : null}
          <input type="hidden" name="definition" value={definitionJson} />

          {state.error ? (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {state.error}
            </p>
          ) : null}

          <section className="flex flex-col gap-4">
            <h2 className="text-sm font-medium text-muted-foreground">
              Dados do formulário
            </h2>

            <div className="flex flex-col gap-2">
              <Label htmlFor="name">Nome do formulário</Label>
              <Input
                id="name"
                name="name"
                value={header.name}
                onChange={(event) => updateHeader("name", event.target.value)}
                maxLength={NAME_MAX_LENGTH}
                placeholder="Ex.: Coleta de dados para ação previdenciária"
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
              <Label htmlFor="area">
                Área jurídica{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </Label>
              <Input
                id="area"
                name="area"
                value={header.area}
                onChange={(event) => updateHeader("area", event.target.value)}
                maxLength={AREA_MAX_LENGTH}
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
                value={header.description}
                onChange={(event) =>
                  updateHeader("description", event.target.value)
                }
                rows={3}
                maxLength={DESCRIPTION_MAX_LENGTH}
                placeholder="Explique ao cliente para que serve esta coleta."
                aria-invalid={state.fieldErrors?.description ? true : undefined}
                aria-describedby={
                  state.fieldErrors?.description
                    ? "description-error"
                    : undefined
                }
                className={FIELD_CLASS}
              />
              <FieldError
                id="description-error"
                message={state.fieldErrors?.description?.[0]}
              />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium text-muted-foreground">
                    Campos do formulário
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {fields.length} de {FORM_MAX_FIELDS} campos
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addField}
                  disabled={fields.length >= FORM_MAX_FIELDS}
                >
                  Adicionar campo
                </Button>
              </div>

              {fields.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
                  Nenhum campo adicionado. Adicione ao menos um campo para poder
                  publicar o formulário depois.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {fields.map((field, index) => {
                    const rule = FORM_FIELD_TYPE_RULES[field.type];

                    return (
                      <li
                        key={field.id}
                        className="flex flex-col gap-3 rounded-lg border p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium">
                            Campo {index + 1}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => moveField(index, -1)}
                              disabled={index === 0}
                              aria-label={`Mover campo ${index + 1} para cima`}
                            >
                              Subir
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => moveField(index, 1)}
                              disabled={index === fields.length - 1}
                              aria-label={`Mover campo ${index + 1} para baixo`}
                            >
                              Descer
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => removeField(field.id)}
                              aria-label={`Remover campo ${index + 1}`}
                            >
                              Remover
                            </Button>
                          </div>
                        </div>

                        <div className="grid gap-3 md:grid-cols-[1fr_1.5fr]">
                          <div className="flex flex-col gap-2">
                            <Label htmlFor={`field-type-${field.id}`}>
                              Tipo
                            </Label>
                            <select
                              id={`field-type-${field.id}`}
                              value={field.type}
                              onChange={(event) =>
                                changeFieldType(
                                  field.id,
                                  event.target.value as FormFieldType,
                                )
                              }
                              className={FIELD_CLASS}
                            >
                              {FORM_FIELD_TYPES.map((type) => (
                                <option key={type} value={type}>
                                  {FORM_FIELD_TYPE_LABELS[type]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-col gap-2">
                            <Label htmlFor={`field-label-${field.id}`}>
                              Rótulo
                            </Label>
                            <Input
                              id={`field-label-${field.id}`}
                              value={field.label}
                              onChange={(event) =>
                                updateField(field.id, {
                                  label: event.target.value,
                                })
                              }
                              maxLength={FORM_FIELD_LABEL_MAX_LENGTH}
                              placeholder="Pergunta exibida ao cliente"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col gap-2">
                          <Label htmlFor={`field-help-${field.id}`}>
                            Texto de ajuda{" "}
                            <span className="font-normal text-muted-foreground">
                              (opcional)
                            </span>
                          </Label>
                          <Input
                            id={`field-help-${field.id}`}
                            value={field.helpText}
                            onChange={(event) =>
                              updateField(field.id, {
                                helpText: event.target.value,
                              })
                            }
                            maxLength={FORM_FIELD_HELP_TEXT_MAX_LENGTH}
                            placeholder="Instrução curta para o cliente"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <input
                            id={`field-required-${field.id}`}
                            type="checkbox"
                            checked={field.required}
                            onChange={(event) =>
                              updateField(field.id, {
                                required: event.target.checked,
                              })
                            }
                            className="h-4 w-4"
                          />
                          <Label htmlFor={`field-required-${field.id}`}>
                            Campo obrigatório
                          </Label>
                        </div>

                        {rule.requiresOptions ? (
                          <div className="flex flex-col gap-2 rounded-md bg-muted/40 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-medium">Opções</p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => addOption(field.id)}
                                disabled={
                                  field.options.length >= FORM_FIELD_MAX_OPTIONS
                                }
                              >
                                Adicionar opção
                              </Button>
                            </div>
                            {field.options.map((option, optionIndex) => (
                              <div
                                key={option.id}
                                className="flex items-center gap-2"
                              >
                                <Label
                                  htmlFor={`field-option-${field.id}-${option.id}`}
                                  className="w-16 shrink-0 text-xs text-muted-foreground"
                                >
                                  Opção {optionIndex + 1}
                                </Label>
                                <Input
                                  id={`field-option-${field.id}-${option.id}`}
                                  value={option.label}
                                  onChange={(event) =>
                                    updateOption(
                                      field.id,
                                      option.id,
                                      event.target.value,
                                    )
                                  }
                                  maxLength={FORM_FIELD_OPTION_LABEL_MAX_LENGTH}
                                  aria-label={`Rótulo da opção ${optionIndex + 1} do campo ${index + 1}`}
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    removeOption(field.id, option.id)
                                  }
                                  disabled={
                                    field.options.length <=
                                    FORM_FIELD_MIN_OPTIONS
                                  }
                                  aria-label={`Remover opção ${optionIndex + 1} do campo ${index + 1}`}
                                >
                                  Remover
                                </Button>
                              </div>
                            ))}
                          </div>
                        ) : null}

                        <p className="font-mono text-xs text-muted-foreground">
                          id estável: {field.id}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}

              {state.fieldErrors?.definition?.length ? (
                <div
                  role="alert"
                  className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <p className="font-medium">Revise os campos:</p>
                  <ul className="list-disc pl-5">
                    {state.fieldErrors.definition.map((message, index) => (
                      <li key={`${index}-${message}`}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <section className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
              <div>
                <h2 className="text-sm font-medium text-muted-foreground">
                  Pré-visualização
                </h2>
                <p className="text-xs text-muted-foreground">
                  Como o cliente verá os campos na coleta.
                </p>
              </div>
              <div className="rounded-lg bg-muted/40 p-3">
                <FormPreview
                  definition={previewDefinition}
                  emptyMessage="Os campos adicionados aparecerão aqui."
                />
              </div>
            </section>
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
