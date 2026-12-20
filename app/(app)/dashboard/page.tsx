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
import { selectOrganizationAction, signOutAction } from "./actions";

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

function OrganizationSelector({
  organizations,
  userName,
  message,
}: {
  organizations: Array<{ id: string; name: string; role: string }>;
  userName: string;
  message?: string;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 p-6 md:p-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Olá, {userName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {organizations.length > 1
              ? "Você participa de mais de um escritório. Selecione um para continuar."
              : "Selecione sua organização para continuar."}
          </p>
        </div>
        <form action={signOutAction}>
          <Button type="submit" variant="outline">
            Sair
          </Button>
        </form>
      </header>

      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Escolha o escritório</CardTitle>
          <CardDescription>
            Selecione a organização que deseja acessar agora.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {organizations.map((org) => (
            <form key={org.id} action={selectOrganizationAction}>
              <input type="hidden" name="organizationId" value={org.id} />
              <Button
                type="submit"
                variant="outline"
                className="w-full justify-start"
              >
                {org.name}
              </Button>
            </form>
          ))}
        </CardContent>
      </Card>
    </main>
  );
}
