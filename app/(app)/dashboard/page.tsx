import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  requireAuth,
  resolveActiveOrganization,
  type ActiveOrganizationMembership,
} from "@/lib/session";
import {
  ForbiddenError,
  MissingOrganizationSelectionError,
} from "@/server/errors";
import { signOutAction } from "../actions";
import { OrganizationSelector } from "../organization-selector";

export const metadata: Metadata = {
  title: "Painel — JusScale AI",
};

type DashboardSearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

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
  const context = await requireAuth();
  const params = await searchParams;
  const requestedOrganizationId =
    typeof params.org === "string" ? params.org : params.org?.[0];

  let membership: ActiveOrganizationMembership;
  try {
    membership = await resolveActiveOrganization(
      context,
      requestedOrganizationId,
    );
  } catch (error) {
    if (error instanceof MissingOrganizationSelectionError) {
      return (
        <OrganizationSelector
          organizations={context.organizations}
          userName={context.user.name}
        />
      );
    }

    if (error instanceof ForbiddenError) {
      return (
        <OrganizationSelector
          organizations={context.organizations}
          userName={context.user.name}
          message={error.message}
        />
      );
    }

    throw error;
  }

  const { organization } = membership;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 p-6 md:p-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{organization.name}</p>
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

      <Card>
        <CardHeader>
          <CardTitle>Seu painel está vazio</CardTitle>
          <CardDescription>
            Ainda não há clientes, atendimentos ou coletas cadastrados neste
            escritório.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Use o menu para começar pelo cadastro de um cliente ou atendimento
            quando estiverem disponíveis.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}

function DashboardLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 p-6 md:p-10">
      <p className="text-sm text-muted-foreground">Carregando painel...</p>
    </main>
  );
}
