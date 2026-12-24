import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function FormularioNotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-6 md:p-10">
      <Card>
        <CardHeader>
          <CardTitle>Formulário não encontrado</CardTitle>
          <CardDescription>
            O formulário não existe ou não está disponível nesta organização.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/formularios">Voltar para formulários</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
