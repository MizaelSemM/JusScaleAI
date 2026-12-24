import type { Metadata } from "next";
import { connection } from "next/server";
import { getRequestIp } from "@/lib/request-ip";
import { PublicRateLimitError } from "@/server/errors";
import { resolvePublicLink } from "@/server/services/public-links";
import { PublicForm } from "./public-form";
import LinkUnavailable from "./unavailable";

// A rota é dinâmica por requisição (token/rate limit/IP): não há shell
// estático aproveitável e o nonce CSP precisa ser aplicado a todo o HTML,
// inclusive aos scripts de hidratação.
export const instant = false;

export const metadata: Metadata = {
  title: "Formulário de coleta — JusScale AI",
  robots: { index: false, follow: false },
};

type PublicPageParams = Promise<{ token: string }>;

export default async function PublicCollectionPage({
  params,
}: {
  params: PublicPageParams;
}) {
  await connection();
  const { token } = await params;
  const ip = await getRequestIp();

  let view: Awaited<ReturnType<typeof resolvePublicLink>>;

  try {
    view = await resolvePublicLink(token, { ip });
  } catch (error) {
    if (error instanceof PublicRateLimitError) {
      return <LinkUnavailable />;
    }
    throw error;
  }

  if (!view) {
    return <LinkUnavailable />;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 p-6 md:p-10">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{view.organizationName}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{view.title}</h1>
      </header>
      <PublicForm token={token} view={view} />
    </main>
  );
}
