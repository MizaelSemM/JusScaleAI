import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { runWithActiveOrganization } from "@/lib/access";
import {
  MATTER_STATUS_LABELS,
  MATTER_STATUS_VALUES,
} from "@/lib/matter-status";
import { buildPath } from "@/lib/navigation";
import { listMattersSchema } from "@/lib/schemas/matter";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../page-organization";
import { OrganizationSelector } from "../organization-selector";
import { listClientOptions } from "@/server/services/clients";
import { listMatters } from "@/server/services/matters";

export const metadata: Metadata = {
  title: "Atendimentos — JusScale AI",
};

type AtendimentosSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:w-44 dark:bg-input/30";

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
  }).format(value);
}

export default function AtendimentosPage({
  searchParams,
}: {
  searchParams: AtendimentosSearchParams;
}) {
  return (
    <Suspense fallback={<AtendimentosLoading />}>
      <AtendimentosContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AtendimentosContent({
  searchParams,
}: {
  searchParams: AtendimentosSearchParams;
}) {
  const params = await searchParams;
  const parsedFilters = listMattersSchema.safeParse({
    search: firstSearchParam(params.q) ?? "",
    status: firstSearchParam(params.status) ?? "all",
    clientId: firstSearchParam(params.clientId),
    page: firstSearchParam(params.page) ?? "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : listMattersSchema.parse({});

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

  const { context, membership } = organizationResult;
  const organizationId = membership.organization.id;

  return runWithActiveOrganization(context, membership, async () => {
    const [result, clients] = await Promise.all([
      listMatters(filters),
      listClientOptions(),
    ]);

    const hasActiveFilters =
      filters.search.length > 0 ||
      filters.status !== "all" ||
      Boolean(filters.clientId);

    const listHref = (page?: number) =>
      buildPath("/atendimentos", {
        org: organizationId,
        q: filters.search || undefined,
        status: filters.status !== "all" ? filters.status : undefined,
        clientId: filters.clientId,
        page: page && page > 1 ? page : undefined,
      });

    const newMatterHref = buildPath("/atendimentos/novo", {
      org: organizationId,
      clientId: filters.clientId,
    });

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">
              {membership.organization.name}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Atendimentos
            </h1>
          </div>
          <Button asChild>
            <Link href={newMatterHref}>Novo atendimento</Link>
          </Button>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Buscar e filtrar</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              method="get"
              action="/atendimentos"
              className="flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="org" value={organizationId} />
              <div className="flex min-w-56 flex-1 flex-col gap-2">
                <Label htmlFor="q">Buscar por título, descrição ou área</Label>
                <Input
                  id="q"
                  name="q"
                  defaultValue={filters.search}
                  placeholder="Ex.: contrato, previdenciário..."
                  maxLength={100}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="status">Status</Label>
                <select
                  id="status"
                  name="status"
                  defaultValue={filters.status}
                  className={SELECT_CLASS}
                >
                  <option value="all">Todos</option>
                  {MATTER_STATUS_VALUES.map((status) => (
                    <option key={status} value={status}>
                      {MATTER_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="clientId">Cliente</Label>
                <select
                  id="clientId"
                  name="clientId"
                  defaultValue={filters.clientId ?? ""}
                  className={SELECT_CLASS}
                >
                  <option value="">Todos os clientes</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                      {client.archivedAt ? " (arquivado)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" variant="outline">
                Buscar
              </Button>
              {hasActiveFilters ? (
                <Button asChild variant="ghost">
                  <Link
                    href={buildPath("/atendimentos", { org: organizationId })}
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
                Nenhum atendimento encontrado.
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {result.items.map((matter) => (
              <li key={matter.id}>
                <Card>
                  <CardContent className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={buildPath(`/atendimentos/${matter.id}`, {
                            org: organizationId,
                          })}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {matter.title}
                        </Link>
                        <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                          {MATTER_STATUS_LABELS[matter.status]}
                        </span>
                        {matter.archivedAt ? (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            Arquivado
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Cliente:{" "}
                        <Link
                          href={buildPath(`/clientes/${matter.client.id}`, {
                            org: organizationId,
                          })}
                          className="underline-offset-4 hover:underline"
                        >
                          {matter.client.name}
                        </Link>
                      </p>
                      <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                        {matter.area ? <span>{matter.area}</span> : null}
                        <span>Aberto em {formatDate(matter.openedAt)}</span>
                      </div>
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link
                        href={buildPath(`/atendimentos/${matter.id}`, {
                          org: organizationId,
                        })}
                      >
                        Ver detalhes
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}

        {result.total > 0 ? (
          <footer className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Página {result.page} de {Math.max(result.totalPages, 1)} ·{" "}
              {result.total}{" "}
              {result.total === 1 ? "atendimento" : "atendimentos"}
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
  });
}

function AtendimentosLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">
        Carregando atendimentos...
      </p>
    </main>
  );
}
