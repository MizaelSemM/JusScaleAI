import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { selectOrganizationAction, signOutAction } from "./actions";

export function OrganizationSelector({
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
