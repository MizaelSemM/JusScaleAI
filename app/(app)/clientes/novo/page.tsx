import type { Metadata } from "next";
import { Suspense } from "react";
import { buildPath } from "@/lib/navigation";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../page-organization";
import { OrganizationSelector } from "../../organization-selector";
import { createClientAction } from "../actions";
import { ClientForm } from "../client-form";

export const metadata: Metadata = {
  title: "Novo cliente — JusScale AI",
};

type NovoClienteSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

export default function NovoClientePage({
  searchParams,
}: {
  searchParams: NovoClienteSearchParams;
}) {
  return (
    <Suspense fallback={<NovoClienteLoading />}>
      <NovoClienteContent searchParams={searchParams} />
    </Suspense>
  );
}

async function NovoClienteContent({
  searchParams,
}: {
  searchParams: NovoClienteSearchParams;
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

  const organizationId = organizationResult.membership.organization.id;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <header>
        <p className="text-sm text-muted-foreground">
          {organizationResult.membership.organization.name}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Novo cliente</h1>
      </header>
      <ClientForm
        action={createClientAction}
        organizationId={organizationId}
        title="Dados do cliente"
        description="Cadastre um cliente pessoa física ou jurídica neste escritório."
        submitLabel="Cadastrar cliente"
        cancelHref={buildPath("/clientes", { org: organizationId })}
      />
    </main>
  );
}

function NovoClienteLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
