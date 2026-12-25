import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { runWithActiveOrganization } from "@/lib/access";
import { MATTER_STATUS_LABELS } from "@/lib/matter-status";
import { buildPath } from "@/lib/navigation";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../page-organization";
import { OrganizationSelector } from "../organization-selector";
import { signOutAction } from "../actions";
import { getDashboardSummary } from "@/server/services/dashboard";

export const metadata: Metadata = {
  title: "Painel — JusScale AI",
};

type DashboardSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
  }).format(value);
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: DashboardSearchParams;
}) {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({
  searchParams,
}: {
  searchParams: DashboardSearchParams;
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

  const { context, membership } = organizationResult;
  const organizationId = membership.organization.id;

  return runWithActiveOrganization(context, membership, async () => {
    const summary = await getDashboardSummary();

    return (
      <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 p-6 md:p-10">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">
              {membership.organization.name}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">
              Olá, {context.user.name}
            </h1>
          </div>
          <form action={signOutAction}>
            <Button type="submit" variant="outline">
              Sair
            </Button>
          </form>
        </header>

        {!summary.hasAnyData ? (
          <Card>
            <CardHeader>
              <CardTitle>Seu painel está vazio</CardTitle>
              <CardDescription>
                Ainda não há clientes, atendimentos ou coletas cadastrados neste
                escritório.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild>
                <Link
                  href={buildPath("/clientes/novo", { org: organizationId })}
                >
                  Cadastrar cliente
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link
                  href={buildPath("/atendimentos/novo", {
                    org: organizationId,
                  })}
                >
                  Novo atendimento
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link
                  href={buildPath("/formularios/novo", {
                    org: organizationId,
                  })}
                >
                  Novo formulário
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardDescription>Clientes ativos</CardDescription>
                  <CardTitle className="text-3xl">
                    {summary.totals.activeClients}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildPath("/clientes", { org: organizationId })}
                    >
                      Ver clientes
                    </Link>
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardDescription>Atendimentos ativos</CardDescription>
                  <CardTitle className="text-3xl">
                    {summary.totals.activeMatters}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={buildPath("/atendimentos", {
                        org: organizationId,
                      })}
                    >
                      Ver atendimentos
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Clientes recentes</CardTitle>
                  <CardDescription>
                    Últimos clientes não arquivados.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {summary.recentClients.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhum cliente ativo.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {summary.recentClients.map((client) => (
                        <li
                          key={client.id}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex flex-col">
                            <Link
                              href={buildPath(`/clientes/${client.id}`, {
                                org: organizationId,
                              })}
                              className="font-medium underline-offset-4 hover:underline"
                            >
                              {client.name}
                            </Link>
                            <span className="text-xs text-muted-foreground">
                              {client.personType === "FISICA"
                                ? "Pessoa física"
                                : "Pessoa jurídica"}{" "}
                              · {formatDate(client.createdAt)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Atendimentos recentes</CardTitle>
                  <CardDescription>
                    Últimos atendimentos não arquivados.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {summary.recentMatters.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhum atendimento recente.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-3">
                      {summary.recentMatters.map((matter) => (
                        <li key={matter.id} className="flex flex-col gap-1">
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
                          <span className="text-xs text-muted-foreground">
                            {matter.client.name} · {formatDate(matter.openedAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </main>
    );
  });
}

function DashboardLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando painel...</p>
    </main>
  );
}
