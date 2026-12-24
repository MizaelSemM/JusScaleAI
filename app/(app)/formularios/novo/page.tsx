import type { Metadata } from "next";
import { Suspense } from "react";
import { runWithActiveOrganization } from "@/lib/access";
import { buildPath } from "@/lib/navigation";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../page-organization";
import { OrganizationSelector } from "../../organization-selector";
import { createFormAction } from "../actions";
import { FormEditor } from "../form-editor";

export const metadata: Metadata = {
  title: "Novo formulário — JusScale AI",
};

type NovoFormularioSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

export default function NovoFormularioPage({
  searchParams,
}: {
  searchParams: NovoFormularioSearchParams;
}) {
  return (
    <Suspense fallback={<NovoFormularioLoading />}>
      <NovoFormularioContent searchParams={searchParams} />
    </Suspense>
  );
}

async function NovoFormularioContent({
  searchParams,
}: {
  searchParams: NovoFormularioSearchParams;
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
    const cancelHref = buildPath("/formularios", { org: organizationId });

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header>
          <p className="text-sm text-muted-foreground">
            {membership.organization.name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Novo formulário
          </h1>
        </header>

        <FormEditor
          action={createFormAction}
          organizationId={organizationId}
          title="Montar formulário"
          description="Adicione os campos que o cliente deverá preencher. O formulário fica como rascunho até ser publicado por OWNER ou ADMIN."
          submitLabel="Salvar rascunho"
          cancelHref={cancelHref}
        />
      </main>
    );
  });
}

function NovoFormularioLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
