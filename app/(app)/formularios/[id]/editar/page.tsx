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
import { formDefinitionSchema } from "@/lib/schemas/form";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../../page-organization";
import { OrganizationSelector } from "../../../organization-selector";
import { FormNotFoundError } from "@/server/errors";
import { getForm } from "@/server/services/forms";
import { updateFormAction } from "../../actions";
import { FormEditor } from "../../form-editor";

export const metadata: Metadata = {
  title: "Editar formulário — JusScale AI",
};

type EditarFormularioParams = Promise<{ id: string }>;
type EditarFormularioSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

export default function EditarFormularioPage({
  params,
  searchParams,
}: {
  params: EditarFormularioParams;
  searchParams: EditarFormularioSearchParams;
}) {
  return (
    <Suspense fallback={<EditarFormularioLoading />}>
      <EditarFormularioContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditarFormularioContent({
  params,
  searchParams,
}: {
  params: EditarFormularioParams;
  searchParams: EditarFormularioSearchParams;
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
    let form;

    try {
      form = await getForm(routeParams.id);
    } catch (error) {
      if (error instanceof FormNotFoundError) {
        notFound();
      }

      throw error;
    }

    const detailHref = buildPath(`/formularios/${form.id}`, {
      org: organizationId,
    });
    const isArchived = form.status === "ARQUIVADO" || form.archivedAt !== null;

    if (isArchived) {
      return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
          <header>
            <Link
              href={detailHref}
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              ← {form.name}
            </Link>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Editar formulário
            </h1>
          </header>
          <Card>
            <CardHeader>
              <CardTitle>Formulário arquivado</CardTitle>
              <CardDescription>
                Formulários arquivados não podem ser editados.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href={detailHref}>Voltar aos detalhes</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      );
    }

    const parsedDefinition = formDefinitionSchema.safeParse(
      form.draftDefinition,
    );

    if (!parsedDefinition.success) {
      return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
          <header>
            <Link
              href={detailHref}
              className="text-sm text-muted-foreground underline-offset-4 hover:underline"
            >
              ← {form.name}
            </Link>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Editar formulário
            </h1>
          </header>
          <Card>
            <CardHeader>
              <CardTitle>Definição inválida</CardTitle>
              <CardDescription>
                A definição salva deste formulário não pôde ser carregada para
                edição.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href={detailHref}>Voltar aos detalhes</Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      );
    }

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header>
          <Link
            href={detailHref}
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            ← {form.name}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">
            {membership.organization.name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Editar formulário
          </h1>
        </header>

        <FormEditor
          action={updateFormAction}
          organizationId={organizationId}
          formId={form.id}
          defaultValues={{
            name: form.name,
            description: form.description ?? "",
            area: form.area ?? "",
            definition: parsedDefinition.data,
          }}
          title="Editar rascunho"
          description={
            form.status === "PUBLICADO"
              ? "Este formulário está publicado. Ao salvar, as alterações viram um novo rascunho e só entram em uma nova versão ao publicar novamente."
              : form.currentVersion > 0
                ? "Há alterações não publicadas. A última versão publicada continua ativa nas coletas até você publicar uma nova versão."
                : "Edite os dados e campos do rascunho. As versões já publicadas permanecem imutáveis."
          }
          submitLabel="Salvar rascunho"
          cancelHref={detailHref}
        />
      </main>
    );
  });
}

function EditarFormularioLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
