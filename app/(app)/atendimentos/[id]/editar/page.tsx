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
} from "../../../page-organization";
import { OrganizationSelector } from "../../../organization-selector";
import { MatterNotFoundError } from "@/server/errors";
import { getMatter } from "@/server/services/matters";
import { updateMatterAction } from "../../actions";
import { MatterForm } from "../../matter-form";

export const metadata: Metadata = {
  title: "Editar atendimento — JusScale AI",
};

type EditarAtendimentoParams = Promise<{ id: string }>;
type EditarAtendimentoSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

export default function EditarAtendimentoPage({
  params,
  searchParams,
}: {
  params: EditarAtendimentoParams;
  searchParams: EditarAtendimentoSearchParams;
}) {
  return (
    <Suspense fallback={<EditarAtendimentoLoading />}>
      <EditarAtendimentoContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditarAtendimentoContent({
  params,
  searchParams,
}: {
  params: EditarAtendimentoParams;
  searchParams: EditarAtendimentoSearchParams;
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
    let matter;

    try {
      matter = await getMatter(routeParams.id);
    } catch (error) {
      if (error instanceof MatterNotFoundError) {
        notFound();
      }

      throw error;
    }

    const detailHref = buildPath(`/atendimentos/${matter.id}`, {
      org: organizationId,
    });
    const isArchived =
      matter.status === "ARQUIVADO" || matter.archivedAt !== null;

    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
        <header>
          <Link
            href={detailHref}
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            ← {matter.title}
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">
            {membership.organization.name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Editar atendimento
          </h1>
        </header>

        {isArchived ? (
          <Card>
            <CardHeader>
              <CardTitle>Atendimento arquivado</CardTitle>
              <CardDescription>
                Atendimentos arquivados não podem ser editados.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href={detailHref}>Voltar ao atendimento</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <MatterForm
            action={updateMatterAction}
            organizationId={organizationId}
            matterId={matter.id}
            fixedClient={{ id: matter.client.id, name: matter.client.name }}
            defaultValues={{
              title: matter.title,
              description: matter.description ?? "",
              area: matter.area ?? "",
            }}
            title="Dados do atendimento"
            description="Atualize título, área e descrição do atendimento."
            submitLabel="Salvar alterações"
            cancelHref={detailHref}
          />
        )}
      </main>
    );
  });
}

function EditarAtendimentoLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
