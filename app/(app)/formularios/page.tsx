import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { runWithActiveOrganization } from "@/lib/access";
import { FORM_STATUS_LABELS, FORM_STATUS_VALUES } from "@/lib/form-status";
import { buildPath } from "@/lib/navigation";
import { listFormsSchema } from "@/lib/schemas/form";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../page-organization";
import { OrganizationSelector } from "../organization-selector";
import { listForms } from "@/server/services/forms";

export const metadata: Metadata = {
  title: "Formulários — JusScale AI",
};

type FormulariosSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:w-44 dark:bg-input/30";

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

function versionSummary(status: string, currentVersion: number): string {
  if (status === "PUBLICADO") {
    return `Publicado · versão v${currentVersion}`;
  }

  if (status === "ARQUIVADO") {
    return currentVersion > 0
      ? `Arquivado · última versão v${currentVersion}`
      : "Arquivado · nunca publicado";
  }

  return currentVersion > 0
    ? `Rascunho · última versão publicada v${currentVersion}`
    : "Rascunho · nunca publicado";
}

export default function FormulariosPage({
  searchParams,
}: {
  searchParams: FormulariosSearchParams;
}) {
  return (
    <Suspense fallback={<FormulariosLoading />}>
      <FormulariosContent searchParams={searchParams} />
    </Suspense>
  );
}

async function FormulariosContent({
  searchParams,
}: {
  searchParams: FormulariosSearchParams;
}) {
  const params = await searchParams;
  const parsedFilters = listFormsSchema.safeParse({
    search: firstSearchParam(params.q) ?? "",
    status: firstSearchParam(params.status) ?? "all",
    page: firstSearchParam(params.page) ?? "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : listFormsSchema.parse({});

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
    const result = await listForms(filters);
    const hasActiveFilters =
      filters.search.length > 0 || filters.status !== "all";

    const listHref = (page?: number) =>
      buildPath("/formularios", {
        org: organizationId,
        q: filters.search || undefined,
        status: filters.status !== "all" ? filters.status : undefined,
        page: page && page > 1 ? page : undefined,
      });

    const clearFiltersHref = buildPath("/formularios", { org: organizationId });
    const newFormHref = buildPath("/formularios/novo", {
      org: organizationId,
    });

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">
              {membership.organization.name}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Formulários
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Crie formulários de coleta de dados personalizados e publique
              versões para os clientes.
            </p>
          </div>
          <Button asChild>
            <Link href={newFormHref}>Novo formulário</Link>
          </Button>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Buscar e filtrar</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              method="get"
              action="/formularios"
              className="flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="org" value={organizationId} />
              <div className="flex min-w-56 flex-1 flex-col gap-2">
                <Label htmlFor="q">Buscar por nome, descrição ou área</Label>
                <Input
                  id="q"
                  name="q"
                  defaultValue={filters.search}
                  placeholder="Ex.: previdenciário, documentos..."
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
                  <option value="all">Todos os status</option>
                  {FORM_STATUS_VALUES.map((status) => (
                    <option key={status} value={status}>
                      {FORM_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" variant="outline">
                Buscar
              </Button>
              {hasActiveFilters ? (
                <Button asChild variant="ghost">
                  <Link href={clearFiltersHref}>Limpar filtros</Link>
                </Button>
              ) : null}
            </form>
          </CardContent>
        </Card>

        {result.items.length === 0 ? (
          <Card>
            <CardContent className="py-6">
              <p className="text-sm text-muted-foreground">
                {hasActiveFilters
                  ? "Nenhum formulário encontrado com os filtros informados."
                  : "Nenhum formulário cadastrado ainda."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {result.items.map((form) => {
              const detailHref = buildPath(`/formularios/${form.id}`, {
                org: organizationId,
              });

              return (
                <li key={form.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={detailHref}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {form.name}
                          </Link>
                          <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                            {FORM_STATUS_LABELS[form.status]}
                          </span>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            {versionSummary(form.status, form.currentVersion)}
                          </span>
                        </div>
                        {form.area ? (
                          <p className="text-sm text-muted-foreground">
                            Área: {form.area}
                          </p>
                        ) : null}
                        {form.description ? (
                          <p className="line-clamp-2 text-sm text-muted-foreground">
                            {form.description}
                          </p>
                        ) : null}
                        <p className="text-xs text-muted-foreground">
                          Atualizado em {formatDateTime(form.updatedAt)}
                        </p>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link href={detailHref}>Ver detalhes</Link>
                      </Button>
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
              {result.total} {result.total === 1 ? "formulário" : "formulários"}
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

function FormulariosLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulários...</p>
    </main>
  );
}
