import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { runWithActiveOrganization } from "@/lib/access";
import { MATTER_STATUS_LABELS } from "@/lib/matter-status";
import { buildPath } from "@/lib/navigation";
import { formatClientDocument } from "@/lib/schemas/client";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../page-organization";
import { OrganizationSelector } from "../../organization-selector";
import { ClientNotFoundError } from "@/server/errors";
import { getClient } from "@/server/services/clients";
import { listMatters } from "@/server/services/matters";
import { archiveClientAction, restoreClientAction } from "../actions";

export const metadata: Metadata = {
  title: "Detalhes do cliente — JusScale AI",
};

type ClienteParams = Promise<{ id: string }>;
type ClienteSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

export default function ClientePage({
  params,
  searchParams,
}: {
  params: ClienteParams;
  searchParams: ClienteSearchParams;
}) {
  return (
    <Suspense fallback={<ClienteLoading />}>
      <ClienteContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ClienteContent({
  params,
  searchParams,
}: {
  params: ClienteParams;
  searchParams: ClienteSearchParams;
}) {
  const [routeParams, query] = await Promise.all([params, searchParams]);
  const organizationResult = await resolvePageOrganization(
    firstSearchParam(query.org),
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

  return runWithActiveOrganization(
    context,
    membership,
    async (activeContext) => {
      let client;

      try {
        client = await getClient(routeParams.id);
      } catch (error) {
        if (error instanceof ClientNotFoundError) {
          notFound();
        }

        throw error;
      }

      const mattersResult = await listMatters({
        clientId: client.id,
        pageSize: 50,
      });
      const canManageArchive =
        activeContext.role === "OWNER" || activeContext.role === "ADMIN";
      const document = formatClientDocument(client.personType, client.document);
      const listHref = buildPath("/clientes", { org: organizationId });
      const editHref = buildPath(`/clientes/${client.id}/editar`, {
        org: organizationId,
      });

      return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Link
                href={listHref}
                className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              >
                ← Clientes
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {client.name}
                </h1>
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
              <p className="text-sm text-muted-foreground">
                {membership.organization.name}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href={editHref}>Editar cliente</Link>
              </Button>
              {canManageArchive ? (
                client.archivedAt ? (
                  <form action={restoreClientAction}>
                    <input type="hidden" name="clientId" value={client.id} />
                    <input type="hidden" name="org" value={organizationId} />
                    <Button type="submit" variant="outline">
                      Restaurar cliente
                    </Button>
                  </form>
                ) : (
                  <form action={archiveClientAction}>
                    <input type="hidden" name="clientId" value={client.id} />
                    <input type="hidden" name="org" value={organizationId} />
                    <Button type="submit" variant="destructive">
                      Arquivar cliente
                    </Button>
                  </form>
                )
              ) : null}
            </div>
          </header>

          {client.archivedAt ? (
            <p
              role="status"
              className="rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
            >
              Cliente arquivado em {formatDateTime(client.archivedAt)}.
            </p>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Dados do cliente</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">Nome</dt>
                  <dd>{client.name}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">
                    {client.personType === "FISICA" ? "CPF" : "CNPJ"}
                  </dt>
                  <dd>{document ?? "Não informado"}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">E-mail</dt>
                  <dd>{client.email ?? "Não informado"}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">Telefone</dt>
                  <dd>{client.phone ?? "Não informado"}</dd>
                </div>
                <div className="flex flex-col gap-1 md:col-span-2">
                  <dt className="text-sm text-muted-foreground">Observações</dt>
                  <dd className="whitespace-pre-wrap">
                    {client.notes ?? "Não informado"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle>Atendimentos</CardTitle>
              {!client.archivedAt ? (
                <Button asChild size="sm">
                  <Link
                    href={buildPath("/atendimentos/novo", {
                      org: organizationId,
                      clientId: client.id,
                    })}
                  >
                    Novo atendimento
                  </Link>
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {mattersResult.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum atendimento cadastrado para este cliente.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {mattersResult.items.map((matter) => (
                    <li
                      key={matter.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3"
                    >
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
                        </div>
                        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                          {matter.area ? <span>{matter.area}</span> : null}
                          <span>
                            Aberto em {formatDateTime(matter.openedAt)}
                          </span>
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
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <p className="text-xs text-muted-foreground">
            Cadastrado em {formatDateTime(client.createdAt)} · Atualizado em{" "}
            {formatDateTime(client.updatedAt)}
          </p>
        </main>
      );
    },
  );
}

function ClienteLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando cliente...</p>
    </main>
  );
}
