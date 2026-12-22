import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function LinkUnavailableCard() {
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Link indisponível</CardTitle>
        <CardDescription>
          Este link de coleta não está mais disponível. Solicite um novo link ao
          escritório responsável.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Por segurança, não informamos o motivo específico.
        </p>
      </CardContent>
    </Card>
  );
}

export default function LinkUnavailable() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center justify-center p-6">
      <LinkUnavailableCard />
    </main>
  );
}
