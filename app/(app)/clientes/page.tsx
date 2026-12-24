import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { runWithActiveOrganization } from "@/lib/access";
import { buildPath } from "@/lib/navigation";
import { formatClientDocument, listClientsSchema } from "@/lib/schemas/client";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../page-organization";
import { OrganizationSelector } from "../organization-selector";
import { listClients } from "@/server/services/clients";

export const metadata: Metadata = {
  title: "Clientes — JusScale AI",
};

type ClientesSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:w-40 dark:bg-input/30";

export default function ClientesPage({
  searchParams,
}: {
  searchParams: ClientesSearchParams;
}) {
  return (
    <Suspense fallback={<ClientesLoading />}>
      <ClientesContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ClientesContent({
  searchParams,
}: {
  searchParams: ClientesSearchParams;
}) {
  const params = await searchParams;
  const parsedFilters = listClientsSchema.safeParse({
    search: firstSearchParam(params.q) ?? "",
    status: firstSearchParam(params.status) ?? "active",
    page: firstSearchParam(params.page) ?? "1",
  });
  const filters = parsedFilters.success
    ? parsedFilters.data
    : listClientsSchema.parse({});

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
    const result = await listClients(filters);
    const isArchivedFilter = filters.status === "archived";
    const currentSearch = filters.search;

    const listHref = (page?: number) =>
      buildPath("/clientes", {
        org: organizationId,
        q: currentSearch || undefined,
        status: isArchivedFilter ? "archived" : undefined,
        page: page && page > 1 ? page : undefined,
      });

    const clearSearchHref = buildPath("/clientes", {
      org: organizationId,
      status: isArchivedFilter ? "archived" : undefined,
    });

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">
              {membership.organization.name}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          </div>
          <Button asChild>
            <Link href={buildPath("/clientes/novo", { org: organizationId })}>
              Novo cliente
            </Link>
          </Button>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Buscar e filtrar</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              method="get"
              action="/clientes"
              className="flex flex-wrap items-end gap-3"
            >
              <input type="hidden" name="org" value={organizationId} />
              <div className="flex min-w-56 flex-1 flex-col gap-2">
                <Label htmlFor="q">Buscar por nome ou CPF/CNPJ</Label>
                <Input
                  id="q"
                  name="q"
                  defaultValue={currentSearch}
                  placeholder="Nome do cliente ou documento"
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
                  <option value="active">Ativos</option>
                  <option value="archived">Arquivados</option>
                </select>
              </div>
              <Button type="submit" variant="outline">
                Buscar
              </Button>
              {currentSearch ? (
                <Button asChild variant="ghost">
                  <Link href={clearSearchHref}>Limpar busca</Link>
                </Button>
              ) : null}
            </form>
          </CardContent>
        </Card>

        {result.items.length === 0 ? (
          <Card>
            <CardContent className="py-6">
              <p className="text-sm text-muted-foreground">
                {isArchivedFilter
                  ? "Nenhum cliente arquivado encontrado."
                  : "Nenhum cliente encontrado."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {result.items.map((client) => {
              const document = formatClientDocument(
                client.personType,
                client.document,
              );

              return (
                <li key={client.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={buildPath(`/clientes/${client.id}`, {
                              org: organizationId,
                            })}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {client.name}
                          </Link>
                          <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                            {client.personType === "FISICA"
                              ? "Pessoa física"
                              : "Pessoa jurídica"}
                          </span>
                          {client.archivedAt ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              Arquivado
                            </span>
                          ) : null}
                        </div>
                        {document ? (
                          <p className="text-sm text-muted-foreground">
                            {client.personType === "FISICA" ? "CPF" : "CNPJ"}:{" "}
                            {document}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                          {client.email ? <span>{client.email}</span> : null}
                          {client.phone ? <span>{client.phone}</span> : null}
                        </div>
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <Link
                          href={buildPath(`/clientes/${client.id}`, {
                            org: organizationId,
                          })}
                        >
                          Ver detalhes
                        </Link>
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
              {result.total} {result.total === 1 ? "cliente" : "clientes"}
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

function ClientesLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando clientes...</p>
    </main>
  );
}
