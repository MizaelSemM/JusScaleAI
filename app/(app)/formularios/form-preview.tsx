"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FORM_FIELD_TYPE_LABELS,
  type FormDefinition,
  type FormFieldDefinition,
} from "@/lib/forms/field-types";

const FIELD_CLASS =
  "min-h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

function RequiredMark({ required }: { required: boolean }) {
  if (!required) {
    return null;
  }

  return (
    <span className="text-destructive" aria-hidden="true">
      {" "}
      *
    </span>
  );
}

function PreviewControl({ field }: { field: FormFieldDefinition }) {
  switch (field.type) {
    case "TEXTO_CURTO":
      return (
        <Input disabled placeholder="Resposta curta" aria-label={field.label} />
      );
    case "TEXTO_LONGO":
      return (
        <textarea
          disabled
          rows={3}
          placeholder="Resposta longa"
          aria-label={field.label}
          className={FIELD_CLASS}
        />
      );
    case "NUMERO":
      return (
        <Input
          disabled
          type="number"
          placeholder="0"
          aria-label={field.label}
        />
      );
    case "DATA":
      return <Input disabled type="date" aria-label={field.label} />;
    case "SELECAO_UNICA":
      return (
        <select
          disabled
          aria-label={field.label}
          className={FIELD_CLASS}
          defaultValue=""
        >
          <option value="">Selecione uma opção</option>
          {(field.options ?? []).map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case "SELECAO_MULTIPLA":
      return (
        <div className="flex flex-col gap-1.5">
          {(field.options ?? []).map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                disabled
                aria-label={option.label}
                className="h-4 w-4"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      );
    case "SIM_NAO":
      return (
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              disabled
              name={`preview-${field.id}`}
              aria-label={`${field.label}: sim`}
              className="h-4 w-4"
            />
            <span>Sim</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              disabled
              name={`preview-${field.id}`}
              aria-label={`${field.label}: não`}
              className="h-4 w-4"
            />
            <span>Não</span>
          </label>
        </div>
      );
    case "CPF":
      return (
        <Input disabled placeholder="000.000.000-00" aria-label={field.label} />
      );
    case "CNPJ":
      return (
        <Input
          disabled
          placeholder="00.000.000/0000-00"
          aria-label={field.label}
        />
      );
    case "EMAIL":
      return (
        <Input
          disabled
          type="email"
          placeholder="nome@exemplo.com"
          aria-label={field.label}
        />
      );
    case "TELEFONE":
      return (
        <Input
          disabled
          type="tel"
          placeholder="(00) 00000-0000"
          aria-label={field.label}
        />
      );
    case "ARQUIVO":
      return (
        <input
          type="file"
          disabled
          aria-label={field.label}
          className={FIELD_CLASS}
        />
      );
  }
}

export function FormPreview({
  definition,
  emptyMessage = "Nenhum campo adicionado ainda.",
}: {
  definition: FormDefinition;
  emptyMessage?: string;
}) {
  const fields = [...definition.fields].sort(
    (first, second) => first.order - second.order,
  );

  if (fields.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {fields.map((field) => (
        <div
          key={field.id}
          className="flex flex-col gap-2 rounded-lg border bg-background p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-sm font-medium">
              {field.label || "Campo sem rótulo"}
              <RequiredMark required={field.required} />
            </Label>
            <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
              {FORM_FIELD_TYPE_LABELS[field.type]}
            </span>
          </div>
          {field.helpText ? (
            <p className="text-xs text-muted-foreground">{field.helpText}</p>
          ) : null}
          <PreviewControl field={field} />
        </div>
      ))}
    </div>
  );
}
