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
import {
  getNextMatterStatuses,
  MATTER_STATUS_LABELS,
} from "@/lib/matter-status";
import { buildPath } from "@/lib/navigation";
import { formatClientDocument } from "@/lib/schemas/client";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../page-organization";
import { OrganizationSelector } from "../../organization-selector";
import { MatterNotFoundError } from "@/server/errors";
import {
  listCollectionLinksForMatter,
  listPublishedFormVersions,
} from "@/server/services/collection-links";
import { getMatter } from "@/server/services/matters";
import {
  getResponseForMatter,
  listFilesForMatter,
} from "@/server/services/responses";
import { archiveMatterAction, changeMatterStatusAction } from "../actions";
import { CollectionSection } from "./collection-section";
import { ResponsesSection } from "./responses-section";
import { MatterStatusForm } from "../matter-status-form";

export const metadata: Metadata = {
  title: "Detalhes do atendimento — JusScale AI",
};

type AtendimentoParams = Promise<{ id: string }>;
type AtendimentoSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

export default function AtendimentoPage({
  params,
  searchParams,
}: {
  params: AtendimentoParams;
  searchParams: AtendimentoSearchParams;
}) {
  return (
    <Suspense fallback={<AtendimentoLoading />}>
      <AtendimentoContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AtendimentoContent({
  params,
  searchParams,
}: {
  params: AtendimentoParams;
  searchParams: AtendimentoSearchParams;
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
      let matter;

      try {
        matter = await getMatter(routeParams.id);
      } catch (error) {
        if (error instanceof MatterNotFoundError) {
          notFound();
        }

        throw error;
      }

      const isArchived =
        matter.status === "ARQUIVADO" || matter.archivedAt !== null;
      const canManageArchive =
        activeContext.role === "OWNER" || activeContext.role === "ADMIN";
      const nextStatuses = getNextMatterStatuses(matter.status);
      const document = formatClientDocument(
        matter.client.personType,
        matter.client.document,
      );
      const listHref = buildPath("/atendimentos", { org: organizationId });
      const editHref = buildPath(`/atendimentos/${matter.id}/editar`, {
        org: organizationId,
      });
      const clientHref = buildPath(`/clientes/${matter.client.id}`, {
        org: organizationId,
      });

      const [publishedForms, links, response, files] = await Promise.all([
        listPublishedFormVersions(),
        listCollectionLinksForMatter(matter.id),
        getResponseForMatter(matter.id),
        listFilesForMatter(matter.id),
      ]);

      return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Link
                href={listHref}
                className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              >
                ← Atendimentos
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {matter.title}
                </h1>
                <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                  {MATTER_STATUS_LABELS[matter.status]}
                </span>
                {matter.archivedAt ? (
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
              {!isArchived ? (
                <Button asChild variant="outline">
                  <Link href={editHref}>Editar atendimento</Link>
                </Button>
              ) : null}
              {canManageArchive && !isArchived ? (
                <form action={archiveMatterAction}>
                  <input type="hidden" name="matterId" value={matter.id} />
                  <input type="hidden" name="org" value={organizationId} />
                  <Button type="submit" variant="destructive">
                    Arquivar atendimento
                  </Button>
                </form>
              ) : null}
            </div>
          </header>

          {matter.archivedAt ? (
            <p
              role="status"
              className="rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
            >
              Atendimento arquivado em {formatDateTime(matter.archivedAt)}.
            </p>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Cliente</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Link
                  href={clientHref}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {matter.client.name}
                </Link>
                <span className="text-sm text-muted-foreground">
                  {matter.client.personType === "FISICA"
                    ? "Pessoa física"
                    : "Pessoa jurídica"}
                </span>
                {document ? (
                  <span className="text-sm text-muted-foreground">
                    {matter.client.personType === "FISICA" ? "CPF" : "CNPJ"}:{" "}
                    {document}
                  </span>
                ) : null}
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={clientHref}>Ver cliente</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Dados do atendimento</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">Área</dt>
                  <dd>{matter.area ?? "Não informada"}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">Aberto em</dt>
                  <dd>{formatDateTime(matter.openedAt)}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">
                    Concluído em
                  </dt>
                  <dd>
                    {matter.closedAt
                      ? formatDateTime(matter.closedAt)
                      : "Não concluído"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">
                    Atualizado em
                  </dt>
                  <dd>{formatDateTime(matter.updatedAt)}</dd>
                </div>
                <div className="flex flex-col gap-1 md:col-span-2">
                  <dt className="text-sm text-muted-foreground">Descrição</dt>
                  <dd className="whitespace-pre-wrap">
                    {matter.description ?? "Não informada"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
              <CardDescription>
                {isArchived
                  ? "Atendimentos arquivados não aceitam alteração de status."
                  : "Escolha uma das próximas etapas permitidas para este atendimento."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isArchived ? (
                <p className="text-sm text-muted-foreground">
                  Status atual: {MATTER_STATUS_LABELS[matter.status]}.
                </p>
              ) : (
                <MatterStatusForm
                  action={changeMatterStatusAction}
                  matterId={matter.id}
                  organizationId={organizationId}
                  allowedStatuses={nextStatuses}
                />
              )}
            </CardContent>
          </Card>

          <CollectionSection
            matterId={matter.id}
            organizationId={organizationId}
            forms={publishedForms}
            links={links}
            canCreate={!isArchived}
          />

          <ResponsesSection
            organizationId={organizationId}
            response={response}
            files={files}
          />

          <p className="text-xs text-muted-foreground">
            Cadastrado em {formatDateTime(matter.createdAt)} · Atualizado em{" "}
            {formatDateTime(matter.updatedAt)}
          </p>
        </main>
      );
    },
  );
}

function AtendimentoLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando atendimento...</p>
    </main>
  );
}
