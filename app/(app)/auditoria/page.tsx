import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withAdmin } from "@/lib/access";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_TYPE_LABELS,
  AUDIT_FIELD_LABELS,
} from "@/lib/audit";
import { MATTER_STATUS_LABELS } from "@/lib/matter-status";
import { buildPath } from "@/lib/navigation";
import { listAuditLogsSchema } from "@/lib/schemas/audit";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../page-organization";
import { OrganizationSelector } from "../organization-selector";
import { listAuditActors, listAuditLogs } from "@/server/services/audit";

export const metadata: Metadata = {
  title: "Auditoria — JusScale AI",
};

type AuditoriaSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:w-44 dark:bg-input/30";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

function formatDateInput(value: Date | undefined): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

function getActionLabel(action: string): string {
  return (AUDIT_ACTION_LABELS as Record<string, string>)[action] ?? action;
}

function getEntityTypeLabel(entityType: string): string {
  return (
    (AUDIT_ENTITY_TYPE_LABELS as Record<string, string>)[entityType] ??
    entityType
  );
}

function formatChangedFields(fields: string[]): string {
  if (fields.length === 0) {
    return "—";
  }

  return fields.map((field) => AUDIT_FIELD_LABELS[field] ?? field).join(", ");
}

function formatStatusMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const record = metadata as Record<string, unknown>;
  const from = record.fromStatus;
  const to = record.toStatus;

  if (typeof from !== "string" || typeof to !== "string") {
    return null;
  }

  const labels = MATTER_STATUS_LABELS as Record<string, string>;
  return `${labels[from] ?? from} → ${labels[to] ?? to}`;
}

export default function AuditoriaPage({
  searchParams,
}: {
  searchParams: AuditoriaSearchParams;
}) {
  return (
    <Suspense fallback={<AuditoriaLoading />}>
      <AuditoriaContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditoriaContent({
  searchParams,
}: {
  searchParams: AuditoriaSearchParams;
}) {
  const params = await searchParams;
  const organizationResult = await resolvePageOrganization(
    firstSearchParam(params.org),
  );

  if (organizationResult.status === "selection-required") {
    return (
      <OrganizationSelector
        organizations={organizationResult.context.organizations}
        userName={organizationResult.context.user.name}
        message={organizationResult.message}
      />
    );
  }

  const { membership } = organizationResult;

  if (!ADMIN_ROLES.has(membership.role)) {
    notFound();
  }

  const rawFilters = {
    entityType: firstSearchParam(params.entityType),
    actorUserId: firstSearchParam(params.actorUserId),
    from: firstSearchParam(params.from),
    to: firstSearchParam(params.to),
    page: firstSearchParam(params.page),
  };
  const parsedFilters = listAuditLogsSchema.safeParse(rawFilters);
  const filters = parsedFilters.success
    ? parsedFilters.data
    : listAuditLogsSchema.parse({});
  const fromInput = formatDateInput(filters.from);
  const toInput = formatDateInput(filters.to);

  return withAdmin(
    async (context) => {
      const organizationId =
        context.organization?.id ?? membership.organization.id;
      const [result, actors] = await Promise.all([
        listAuditLogs(filters),
        listAuditActors(),
      ]);

      const hasActiveFilters =
        filters.entityType !== "all" ||
        Boolean(filters.actorUserId) ||
        Boolean(filters.from) ||
        Boolean(filters.to);

      const listHref = (page?: number) =>
        buildPath("/auditoria", {
          org: organizationId,
          entityType:
            filters.entityType !== "all" ? filters.entityType : undefined,
          actorUserId: filters.actorUserId,
          from: fromInput || undefined,
          to: toInput || undefined,
          page: page && page > 1 ? page : undefined,
        });

      return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {membership.organization.name}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight">
                Auditoria
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Registro append-only de ações sensíveis, sem valores de campos
                pessoais.
              </p>
            </div>
          </header>

          <Card>
            <CardHeader>
              <CardTitle>Filtrar registros</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                method="get"
                action="/auditoria"
                className="flex flex-wrap items-end gap-3"
              >
                <input type="hidden" name="org" value={organizationId} />
                <div className="flex flex-col gap-2">
                  <Label htmlFor="entityType">Entidade</Label>
                  <select
                    id="entityType"
                    name="entityType"
                    defaultValue={filters.entityType}
                    className={SELECT_CLASS}
                  >
                    <option value="all">Todas</option>
                    <option value="client">Clientes</option>
                    <option value="matter">Atendimentos</option>
                    <option value="form">Formulários</option>
                    <option value="collection_link">Links de coleta</option>
                    <option value="submission">Respostas</option>
                    <option value="file">Arquivos</option>
                  </select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="actorUserId">Ator</Label>
                  <select
                    id="actorUserId"
                    name="actorUserId"
                    defaultValue={filters.actorUserId ?? ""}
                    className={SELECT_CLASS}
                  >
                    <option value="">Todos os atores</option>
                    {actors.map((actorUserId) => (
                      <option key={actorUserId} value={actorUserId}>
                        {actorUserId}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="from">De</Label>
                  <Input
                    id="from"
                    name="from"
                    type="date"
                    defaultValue={fromInput}
                    className="md:w-36"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="to">Até</Label>
                  <Input
                    id="to"
                    name="to"
                    type="date"
                    defaultValue={toInput}
                    className="md:w-36"
                  />
                </div>
                <Button type="submit" variant="outline">
                  Filtrar
                </Button>
                {hasActiveFilters ? (
                  <Button asChild variant="ghost">
                    <Link
                      href={buildPath("/auditoria", { org: organizationId })}
                    >
                      Limpar filtros
                    </Link>
                  </Button>
                ) : null}
              </form>
            </CardContent>
          </Card>

          {result.items.length === 0 ? (
            <Card>
              <CardContent className="py-6">
                <p className="text-sm text-muted-foreground">
                  Nenhum registro de auditoria encontrado.
                </p>
              </CardContent>
            </Card>
          ) : (
            <ul className="flex flex-col gap-3">
              {result.items.map((log) => {
                const entityHref =
                  log.entityType === "client"
                    ? buildPath(`/clientes/${log.entityId}`, {
                        org: organizationId,
                      })
                    : log.entityType === "matter"
                      ? buildPath(`/atendimentos/${log.entityId}`, {
                          org: organizationId,
                        })
                      : log.entityType === "form"
                        ? buildPath(`/formularios/${log.entityId}`, {
                            org: organizationId,
                          })
                        : null;
                const metadataLabel = formatStatusMetadata(log.metadata);

                return (
                  <li key={log.id}>
                    <Card>
                      <CardContent className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">
                                {getActionLabel(log.action)}
                              </p>
                              <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                                {getEntityTypeLabel(log.entityType)}
                              </span>
                              {metadataLabel ? (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                                  {metadataLabel}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {entityHref ? (
                                <Link
                                  href={entityHref}
                                  className="font-mono text-xs underline-offset-4 hover:underline"
                                >
                                  {log.entityId}
                                </Link>
                              ) : (
                                <span className="font-mono text-xs">
                                  {log.entityId}
                                </span>
                              )}
                            </p>
                          </div>
                          <time
                            dateTime={log.createdAt.toISOString()}
                            className="text-sm text-muted-foreground"
                          >
                            {formatDateTime(log.createdAt)}
                          </time>
                        </div>
                        <dl className="grid gap-3 text-sm md:grid-cols-3">
                          <div className="flex flex-col gap-0.5">
                            <dt className="text-muted-foreground">Ator</dt>
                            <dd className="break-all font-mono text-xs">
                              {log.actorUserId ?? "Sistema (envio público)"}
                            </dd>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <dt className="text-muted-foreground">
                              Campos alterados
                            </dt>
                            <dd>{formatChangedFields(log.changedFields)}</dd>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            <dt className="text-muted-foreground">
                              Requisição
                            </dt>
                            <dd className="break-all font-mono text-xs">
                              {log.requestId ?? "—"}
                            </dd>
                          </div>
                        </dl>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}

          {result.total > 0 ? (
            <footer className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                Página {result.page} de {Math.max(result.totalPages, 1)} ·{" "}
                {result.total} {result.total === 1 ? "registro" : "registros"}
              </p>
              <div className="flex gap-2">
                {result.page > 1 ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={listHref(result.page - 1)}>Anterior</Link>
                  </Button>
                ) : null}
                {result.page < result.totalPages ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={listHref(result.page + 1)}>Próxima</Link>
                  </Button>
                ) : null}
              </div>
            </footer>
          ) : null}
        </main>
      );
    },
    { organizationId: membership.organization.id },
  );
}

function AuditoriaLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando auditoria...</p>
    </main>
  );
}
