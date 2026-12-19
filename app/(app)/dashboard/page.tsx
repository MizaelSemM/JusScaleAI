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
import { requireAuth } from "@/lib/session";
import { signOutAction } from "./actions";

export const metadata: Metadata = {
  title: "Painel — JusScale AI",
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const { user, organization } = await requireAuth();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-8 p-6 md:p-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{organization.name}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            Olá, {user.name}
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
