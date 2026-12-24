import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AtendimentoNotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <Card>
        <CardHeader>
          <CardTitle>Atendimento não encontrado</CardTitle>
          <CardDescription>
            O atendimento não existe ou não está disponível nesta organização.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/atendimentos">Voltar para atendimentos</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
