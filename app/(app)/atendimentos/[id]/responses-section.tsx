import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buildPath } from "@/lib/navigation";
import { formatClientDocument } from "@/lib/schemas/client";
import type {
  MatterFileSummary,
  MatterResponseFieldView,
  MatterResponseView,
} from "@/server/services/responses";

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateOnly(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "UTC",
  }).format(parsed);
}

function formatAnswer(
  field: MatterResponseFieldView,
  files: MatterFileSummary[],
): string {
  const value = field.value;

  if (value === null || value === undefined) {
    return "Não informado";
  }

  if (field.type === "ARQUIVO") {
    if (!Array.isArray(value)) {
      return "Não informado";
    }

    const names = value.map((fileId) => {
      const file = files.find((candidate) => candidate.id === fileId);
      return file?.originalName ?? "Arquivo não disponível";
    });

    return names.length > 0 ? names.join(", ") : "Não informado";
  }

  if (field.type === "SELECAO_UNICA" && typeof value === "string") {
    return field.options.find((option) => option.id === value)?.label ?? value;
  }

  if (field.type === "SELECAO_MULTIPLA" && Array.isArray(value)) {
    const labels = value.map((optionId) => {
      if (typeof optionId !== "string") {
        return String(optionId);
      }
      return (
        field.options.find((option) => option.id === optionId)?.label ??
        optionId
      );
    });

    return labels.length > 0 ? labels.join(", ") : "Não informado";
  }

  if (field.type === "SIM_NAO" && typeof value === "boolean") {
    return value ? "Sim" : "Não";
  }

  if (typeof value === "string") {
    if (field.type === "DATA") {
      return formatDateOnly(value);
    }

    if (field.type === "CPF") {
      return formatClientDocument("FISICA", value) ?? value;
    }

    if (field.type === "CNPJ") {
      return formatClientDocument("JURIDICA", value) ?? value;
    }

    return value;
  }

  return String(value);
}

function scanStatusLabel(status: MatterFileSummary["scanStatus"]): string {
  if (status === "LIMPO") {
    return "Verificado";
  }

  if (status === "INFECTADO") {
    return "Infectado";
  }

  return "Não verificado";
}

export function ResponsesSection({
  organizationId,
  response,
  files,
}: {
  organizationId: string;
  response: MatterResponseView | null;
  files: MatterFileSummary[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Respostas e documentos</CardTitle>
        <CardDescription>
          Respostas recebidas pelo link de coleta e arquivos enviados pelo
          cliente. Downloads usam URL assinada temporária e são auditados.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {response ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">
                {response.formName} · v{response.formVersion}
              </p>
              <p className="text-xs text-muted-foreground">
                Recebida em {formatDateTime(response.submittedAt)}
              </p>
            </div>
            <dl className="grid gap-3 md:grid-cols-2">
              {response.fields.map((field) => (
                <div
                  key={field.fieldId}
                  className="flex flex-col gap-1 rounded-lg border p-3"
                >
                  <dt className="text-sm text-muted-foreground">
                    {field.label}
                  </dt>
                  <dd className="whitespace-pre-wrap break-words text-sm">
                    {formatAnswer(field, files)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma resposta recebida para este atendimento.
          </p>
        )}

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-muted-foreground">
            Arquivos enviados
          </h3>
          {files.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum arquivo enviado.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {files.map((file) => (
                <li
                  key={file.id}
                  className="flex flex-col gap-2 rounded-lg border p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="break-all text-sm font-medium">
                        {file.originalName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {file.fieldLabel ? `${file.fieldLabel} · ` : ""}
                        {formatFileSize(file.sizeBytes)} · {file.mimeType}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Enviado em {formatDateTime(file.createdAt)} · Status:{" "}
                        {scanStatusLabel(file.scanStatus)}
                      </span>
                    </div>
                    {file.scanStatus !== "INFECTADO" ? (
                      <Button asChild variant="outline" size="sm">
                        <a
                          href={buildPath(`/api/arquivos/${file.id}`, {
                            org: organizationId,
                          })}
                        >
                          Baixar
                        </a>
                      </Button>
                    ) : null}
                  </div>
                  {file.scanStatus === "NAO_VERIFICADO" ? (
                    <p
                      role="status"
                      className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
                    >
                      Aviso: este arquivo ainda não passou por verificação
                      antivírus. Baixe apenas se confiar na origem.
                    </p>
                  ) : null}
                  {file.scanStatus === "INFECTADO" ? (
                    <p
                      role="alert"
                      className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                      Arquivo bloqueado para download por suspeita de malware.
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
