import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { runWithActiveOrganization } from "@/lib/access";
import type { Client } from "@/lib/generated/prisma/client";
import { buildPath } from "@/lib/navigation";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../../page-organization";
import { OrganizationSelector } from "../../../organization-selector";
import { ClientNotFoundError } from "@/server/errors";
import { getClient } from "@/server/services/clients";
import { updateClientAction } from "../../actions";
import { ClientForm } from "../../client-form";
import type { ClientFormValues } from "../../form-types";

export const metadata: Metadata = {
  title: "Editar cliente — JusScale AI",
};

type EditarClienteParams = Promise<{ id: string }>;
type EditarClienteSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

function toFormValues(client: Client): ClientFormValues {
  return {
    personType: client.personType,
    name: client.name,
    email: client.email ?? "",
    phone: client.phone ?? "",
    document: client.document ?? "",
    notes: client.notes ?? "",
  };
}

export default function EditarClientePage({
  params,
  searchParams,
}: {
  params: EditarClienteParams;
  searchParams: EditarClienteSearchParams;
}) {
  return (
    <Suspense fallback={<EditarClienteLoading />}>
      <EditarClienteContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditarClienteContent({
  params,
  searchParams,
}: {
  params: EditarClienteParams;
  searchParams: EditarClienteSearchParams;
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

  return runWithActiveOrganization(context, membership, async () => {
    let client: Client;

    try {
      client = await getClient(routeParams.id);
    } catch (error) {
      if (error instanceof ClientNotFoundError) {
        notFound();
      }

      throw error;
    }

    const detailHref = buildPath(`/clientes/${client.id}`, {
      org: organizationId,
    });

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header>
          <Link
            href={detailHref}
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            ← {client.name}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">
            {membership.organization.name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Editar cliente
          </h1>
        </header>
        <ClientForm
          action={updateClientAction}
          organizationId={organizationId}
          clientId={client.id}
          defaultValues={toFormValues(client)}
          title="Dados do cliente"
          description="Atualize as informações cadastrais deste cliente."
          submitLabel="Salvar alterações"
          cancelHref={detailHref}
        />
      </main>
    );
  });
}

function EditarClienteLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
