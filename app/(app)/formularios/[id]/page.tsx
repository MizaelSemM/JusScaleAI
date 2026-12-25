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
import { FORM_STATUS_LABELS } from "@/lib/form-status";
import type { FormDefinition } from "@/lib/forms/field-types";
import { buildPath } from "@/lib/navigation";
import { formDefinitionSchema } from "@/lib/schemas/form";
import {
  firstSearchParam,
  resolvePageOrganization,
} from "../../page-organization";
import { OrganizationSelector } from "../../organization-selector";
import { FormNotFoundError } from "@/server/errors";
import { getForm, listFormVersions } from "@/server/services/forms";
import { FormManagementButtons } from "../form-management-buttons";
import { FormPreview } from "../form-preview";

export const metadata: Metadata = {
  title: "Detalhes do formulário — JusScale AI",
};

type FormularioParams = Promise<{ id: string }>;
type FormularioSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(value);
}

function parseDefinitionForDisplay(definition: unknown): FormDefinition | null {
  const parsed = formDefinitionSchema.safeParse(definition);
  return parsed.success ? parsed.data : null;
}

export default function FormularioPage({
  params,
  searchParams,
}: {
  params: FormularioParams;
  searchParams: FormularioSearchParams;
}) {
  return (
    <Suspense fallback={<FormularioLoading />}>
      <FormularioContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function FormularioContent({
  params,
  searchParams,
}: {
  params: FormularioParams;
  searchParams: FormularioSearchParams;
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
      let form;

      try {
        form = await getForm(routeParams.id);
      } catch (error) {
        if (error instanceof FormNotFoundError) {
          notFound();
        }

        throw error;
      }

      const versions = await listFormVersions(form.id);
      const isArchived =
        form.status === "ARQUIVADO" || form.archivedAt !== null;
      const canManage =
        activeContext.role === "OWNER" || activeContext.role === "ADMIN";
      const listHref = buildPath("/formularios", { org: organizationId });
      const editHref = buildPath(`/formularios/${form.id}/editar`, {
        org: organizationId,
      });
      const draftDefinition = parseDefinitionForDisplay(form.draftDefinition);
      const latestVersion = form.latestVersion;

      return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Link
                href={listHref}
                className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              >
                ← Formulários
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {form.name}
                </h1>
                <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                  {FORM_STATUS_LABELS[form.status]}
                </span>
                {form.status === "RASCUNHO" && form.currentVersion > 0 ? (
                  <span className="rounded-full border px-2 py-0.5 text-xs font-medium">
                    Alterações não publicadas
                  </span>
                ) : null}
                {form.currentVersion > 0 ? (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    Última versão publicada: v{form.currentVersion}
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    Nunca publicado
                  </span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {membership.organization.name}
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 md:items-end">
              {!isArchived ? (
                <Button asChild variant="outline">
                  <Link href={editHref}>Editar formulário</Link>
                </Button>
              ) : null}
              <FormManagementButtons
                formId={form.id}
                organizationId={organizationId}
                status={form.status}
                canManage={canManage}
              />
            </div>
          </header>

          {form.archivedAt ? (
            <p
              role="status"
              className="rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
            >
              Formulário arquivado em {formatDateTime(form.archivedAt)}.
            </p>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Dados do formulário</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 md:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">
                    Área jurídica
                  </dt>
                  <dd>{form.area ?? "Não informada"}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">
                    Última versão publicada
                  </dt>
                  <dd>
                    {latestVersion
                      ? `v${latestVersion.version} em ${formatDateTime(latestVersion.publishedAt)}`
                      : "Nenhuma versão publicada"}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">Criado em</dt>
                  <dd>{formatDateTime(form.createdAt)}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-sm text-muted-foreground">
                    Atualizado em
                  </dt>
                  <dd>{formatDateTime(form.updatedAt)}</dd>
                </div>
                <div className="flex flex-col gap-1 md:col-span-2">
                  <dt className="text-sm text-muted-foreground">Descrição</dt>
                  <dd className="whitespace-pre-wrap">
                    {form.description ?? "Não informada"}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rascunho atual</CardTitle>
              <CardDescription>
                {form.status === "PUBLICADO"
                  ? "O rascunho atual corresponde à versão publicada."
                  : form.status === "ARQUIVADO"
                    ? "Formulário arquivado não pode mais ser editado."
                    : form.currentVersion > 0
                      ? "Há alterações ainda não publicadas. As coletas usam a última versão publicada, nunca o rascunho."
                      : "Este formulário ainda não foi publicado."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {draftDefinition ? (
                <FormPreview
                  definition={draftDefinition}
                  emptyMessage="Nenhum campo no rascunho."
                />
              ) : (
                <p
                  role="alert"
                  className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  A definição do rascunho é inválida e precisa ser corrigida.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Histórico de versões</CardTitle>
              <CardDescription>
                Cada publicação cria uma versão imutável. Editar um formulário
                publicado gera um novo rascunho para a próxima publicação.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {versions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma versão publicada ainda.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {versions.map((version) => {
                    const versionDefinition = parseDefinitionForDisplay(
                      version.definition,
                    );

                    return (
                      <li
                        key={version.id}
                        className="flex flex-col gap-2 rounded-lg border p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-medium">
                            Versão v{version.version}
                          </p>
                          {version.version === form.currentVersion ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              Última publicada
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Publicada em {formatDateTime(version.publishedAt)} por{" "}
                          <span className="font-mono text-xs">
                            {version.publishedByUserId}
                          </span>
                        </p>
                        <details open={version.version === form.currentVersion}>
                          <summary className="cursor-pointer text-sm text-muted-foreground underline-offset-4 hover:underline">
                            Ver perguntas da versão
                          </summary>
                          <div className="mt-3">
                            {versionDefinition ? (
                              <FormPreview definition={versionDefinition} />
                            ) : (
                              <p className="text-sm text-destructive">
                                Definição desta versão inválida.
                              </p>
                            )}
                          </div>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </main>
      );
    },
  );
}

function FormularioLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
