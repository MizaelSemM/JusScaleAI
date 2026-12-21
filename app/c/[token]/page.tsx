import type { Metadata } from "next";
import { Suspense } from "react";
import { resolvePublicLink } from "@/server/services/public-links";
import { PublicFormPreview } from "./public-form-preview";
import LinkUnavailable from "./unavailable";

export const metadata: Metadata = {
  title: "Formulário de coleta — JusScale AI",
  robots: { index: false, follow: false },
};

type PublicPageParams = Promise<{ token: string }>;

export default function PublicCollectionPage({
  params,
}: {
  params: PublicPageParams;
}) {
  return (
    <Suspense fallback={<PublicLoading />}>
      <PublicCollectionContent params={params} />
    </Suspense>
  );
}

async function PublicCollectionContent({
  params,
}: {
  params: PublicPageParams;
}) {
  const { token } = await params;
  const view = await resolvePublicLink(token);

  if (!view) {
    return <LinkUnavailable />;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 p-6 md:p-10">
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{view.organizationName}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{view.title}</h1>
      </header>
      <PublicFormPreview view={view} />
    </main>
  );
}

function PublicLoading() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center justify-center p-6">
      <p className="text-sm text-muted-foreground">Carregando formulário...</p>
    </main>
  );
}
