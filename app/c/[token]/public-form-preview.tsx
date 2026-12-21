import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FORM_FIELD_TYPE_LABELS } from "@/lib/forms/field-types";
import type { PublicFormView } from "@/server/services/public-links";

function AnswerPreview({ type }: { type: string }) {
  if (type === "TEXTO_LONGO") {
    return (
      <div className="h-16 rounded-lg border bg-muted/30" aria-hidden="true" />
    );
  }

  if (type === "SIM_NAO") {
    return (
      <div
        className="flex gap-4 text-sm text-muted-foreground"
        aria-hidden="true"
      >
        <span>() Sim</span>
        <span>() Não</span>
      </div>
    );
  }

  if (type === "SELECAO_UNICA" || type === "SELECAO_MULTIPLA") {
    return (
      <div className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
        Opções disponíveis na pergunta acima
      </div>
    );
  }

  if (type === "ARQUIVO") {
    return (
      <div className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
        Envio de documento (disponível em breve)
      </div>
    );
  }

  return (
    <div className="h-8 rounded-lg border bg-muted/30" aria-hidden="true" />
  );
}

/** Pré-visualização somente leitura da estrutura do formulário publicado. */
export function PublicFormPreview({ view }: { view: PublicFormView }) {
  const fields = [...view.definition.fields].sort((a, b) => a.order - b.order);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{view.formName}</CardTitle>
        <CardDescription>
          {view.formDescription ?? "Preencha os campos abaixo."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {fields.map((field) => (
          <div
            key={field.id}
            className="flex flex-col gap-2 rounded-lg border p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">
                {field.label}
                {field.required ? (
                  <span className="text-destructive" aria-hidden="true">
                    {" "}
                    *
                  </span>
                ) : null}
              </p>
              <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                {FORM_FIELD_TYPE_LABELS[field.type]}
              </span>
            </div>

            {field.helpText ? (
              <p className="text-xs text-muted-foreground">{field.helpText}</p>
            ) : null}

            {field.options && field.options.length > 0 ? (
              <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                {field.options.map((option) => (
                  <span key={option.id}>
                    {field.type === "SELECAO_MULTIPLA" ? "☐" : "○"}{" "}
                    {option.label}
                  </span>
                ))}
              </div>
            ) : null}

            <AnswerPreview type={field.type} />
          </div>
        ))}

        <p
          role="status"
          className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
        >
          O envio das respostas estará disponível em breve. Por enquanto, este
          formulário é apenas uma pré-visualização.
        </p>
      </CardContent>
    </Card>
  );
}
