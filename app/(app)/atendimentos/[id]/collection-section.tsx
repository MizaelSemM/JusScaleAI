"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COLLECTION_LINK_DEFAULT_TTL_DAYS } from "@/lib/collection-token";
import {
  createCollectionLinkAction,
  revokeCollectionLinkAction,
} from "./collection-actions";
import type {
  CollectionFormState,
  CollectionSectionProps,
} from "./collection-types";

const FIELD_CLASS =
  "min-h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function linkState(link: CollectionSectionProps["links"][number]): string {
  if (link.submittedAt) {
    return "Concluído";
  }

  if (link.status === "REVOGADO" || link.revokedAt) {
    return "Revogado";
  }

  if (new Date(link.expiresAt).getTime() <= Date.now()) {
    return "Expirado";
  }

  return "Ativo";
}

export function CollectionSection({
  matterId,
  organizationId,
  forms,
  links,
  canCreate,
}: CollectionSectionProps) {
  const [createState, createAction, createPending] = useActionState<
    CollectionFormState,
    FormData
  >(createCollectionLinkAction, {});
  const [copied, setCopied] = useState(false);

  const publicUrl =
    createState.token && typeof window !== "undefined"
      ? `${window.location.origin}/c/${createState.token}`
      : createState.token
        ? `/c/${createState.token}`
        : null;

  async function copyLink() {
    if (!publicUrl) {
      return;
    }

    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Coleta de dados</CardTitle>
        <CardDescription>
          Gere um link público para o cliente responder ao formulário publicado
          e enviar documentos. Cada link aceita um único envio; após a resposta,
          o estado fica &quot;Concluído&quot; e um novo envio exige gerar outro
          link. O link expira automaticamente e pode ser revogado a qualquer
          momento.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {createState.error ? (
          <p
            role="alert"
            className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {createState.error}
          </p>
        ) : null}

        {publicUrl ? (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3">
            <p className="text-sm font-medium">
              Link criado — copie agora, ele não será exibido novamente.
            </p>
            <code className="break-all rounded bg-background p-2 text-xs">
              {publicUrl}
            </code>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" onClick={copyLink}>
                {copied ? "Copiado!" : "Copiar link"}
              </Button>
              <span className="text-xs text-muted-foreground">
                {createState.formName
                  ? `Formulário: ${createState.formName} · `
                  : ""}
                {createState.expiresAt
                  ? `Válido até ${formatDateTime(createState.expiresAt)}`
                  : ""}
              </span>
            </div>
          </div>
        ) : null}

        {canCreate ? (
          <form
            action={createAction}
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="matterId" value={matterId} />
            <input type="hidden" name="org" value={organizationId} />

            <div className="flex min-w-56 flex-1 flex-col gap-2">
              <Label htmlFor="collection-form">Formulário publicado</Label>
              <select
                id="collection-form"
                name="formVersionId"
                required
                className={FIELD_CLASS}
              >
                <option value="">Selecione um formulário</option>
                {forms.map((form) => (
                  <option key={form.id} value={form.id}>
                    {form.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="collection-days">Validade (dias)</Label>
              <Input
                id="collection-days"
                name="expiresInDays"
                type="number"
                min={1}
                max={30}
                defaultValue={COLLECTION_LINK_DEFAULT_TTL_DAYS}
                className="md:w-28"
              />
            </div>

            <Button
              type="submit"
              disabled={createPending || forms.length === 0}
            >
              {createPending ? "Gerando..." : "Gerar link"}
            </Button>
          </form>
        ) : null}

        {forms.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Não há formulários publicados. Publique um formulário em
            &quot;Formulários&quot; antes de gerar um link.
          </p>
        ) : null}

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium text-muted-foreground">
            Links deste atendimento
          </h3>
          {links.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum link gerado para este atendimento.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {links.map((link) => (
                <RevokeLinkRow
                  key={link.id}
                  link={link}
                  matterId={matterId}
                  organizationId={organizationId}
                  state={linkState(link)}
                />
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function RevokeLinkRow({
  link,
  matterId,
  organizationId,
  state,
}: {
  link: CollectionSectionProps["links"][number];
  matterId: string;
  organizationId: string;
  state: string;
}) {
  const [revokeState, revokeAction, revokePending] = useActionState<
    CollectionFormState,
    FormData
  >(revokeCollectionLinkAction, {});
  const active = state === "Ativo";

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">
            v{link.formVersion.version} — {link.formVersion.form.name}
          </span>
          <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
            {state}
          </span>
        </div>
        <span className="text-xs text-muted-foreground">
          Criado em {formatDateTime(link.createdAt)} · Expira em{" "}
          {formatDateTime(link.expiresAt)} · {link.accessCount} acessos
          {link.lastAccessedAt
            ? ` · Último acesso em ${formatDateTime(link.lastAccessedAt)}`
            : ""}
        </span>
        {link.submittedAt ? (
          <span className="text-xs text-muted-foreground">
            Resposta recebida em {formatDateTime(link.submittedAt)}
          </span>
        ) : null}
        {revokeState.error ? (
          <span role="alert" className="text-sm text-destructive">
            {revokeState.error}
          </span>
        ) : null}
      </div>
      {active ? (
        <form action={revokeAction}>
          <input type="hidden" name="linkId" value={link.id} />
          <input type="hidden" name="matterId" value={matterId} />
          <input type="hidden" name="org" value={organizationId} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={revokePending}
          >
            {revokePending ? "Revogando..." : "Revogar"}
          </Button>
        </form>
      ) : null}
    </li>
  );
}
