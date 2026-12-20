import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
import { buildPath } from "@/lib/navigation";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../page-organization";
import { OrganizationSelector } from "../../organization-selector";
import { ClientNotFoundError } from "@/server/errors";
import { getClient, listClientOptions } from "@/server/services/clients";
import { createMatterAction } from "../actions";
import { MatterForm } from "../matter-form";

export const metadata: Metadata = {
  title: "Novo atendimento — JusScale AI",
};

type NovoAtendimentoSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

export default function NovoAtendimentoPage({
  searchParams,
}: {
  searchParams: NovoAtendimentoSearchParams;
}) {
  return (
    <Suspense fallback={<NovoAtendimentoLoading />}>
      <NovoAtendimentoContent searchParams={searchParams} />
    </Suspense>
  );
}

async function NovoAtendimentoContent({
  searchParams,
}: {
  searchParams: NovoAtendimentoSearchParams;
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
  const requestedClientId = firstSearchParam(params.clientId);

  return runWithActiveOrganization(context, membership, async () => {
    let fixedClient: {
      id: string;
      name: string;
      archivedAt: Date | null;
    } | null = null;

    if (requestedClientId) {
      try {
        fixedClient = await getClient(requestedClientId);
      } catch (error) {
        if (error instanceof ClientNotFoundError) {
          notFound();
        }

        throw error;
      }
    }

    const clientOptions = fixedClient
      ? []
      : await listClientOptions({ activeOnly: true });

    const cancelHref = fixedClient
      ? buildPath(`/clientes/${fixedClient.id}`, { org: organizationId })
      : buildPath("/atendimentos", { org: organizationId });

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header>
          <p className="text-sm text-muted-foreground">
            {membership.organization.name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Novo atendimento
          </h1>
        </header>

        {fixedClient?.archivedAt ? (
          <Card>
            <CardHeader>
              <CardTitle>Cliente arquivado</CardTitle>
              <CardDescription>
                Não é possível criar novos atendimentos para um cliente
                arquivado.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href={cancelHref}>Voltar ao cliente</Link>
              </Button>
            </CardContent>
          </Card>
        ) : !fixedClient && clientOptions.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Nenhum cliente ativo</CardTitle>
              <CardDescription>
                Cadastre um cliente ativo antes de abrir um atendimento.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link
                  href={buildPath("/clientes/novo", { org: organizationId })}
                >
                  Cadastrar cliente
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <MatterForm
            action={createMatterAction}
            organizationId={organizationId}
            fixedClient={
              fixedClient
                ? { id: fixedClient.id, name: fixedClient.name }
                : undefined
            }
            clientOptions={clientOptions.map((client) => ({
              id: client.id,
              name: client.name,
              archivedAt: client.archivedAt,
            }))}
            title="Dados do atendimento"
            description="Abra um atendimento vinculado a um cliente da organização."
            submitLabel="Criar atendimento"
            cancelHref={cancelHref}
          />
        )}
      </main>
    );
  });
}

function NovoAtendimentoLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
