export const AUDIT_ENTITY_TYPES = [
  "client",
  "matter",
  "form",
  "collection_link",
  "submission",
  "file",
] as const;

export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export const AUDIT_ACTIONS = [
  "client.created",
  "client.updated",
  "client.archived",
  "client.restored",
  "matter.created",
  "matter.updated",
  "matter.status_changed",
  "matter.archived",
  "form.created",
  "form.updated",
  "form.published",
  "form.archived",
  "collection_link.created",
  "collection_link.revoked",
  "submission.received",
  "file.downloaded",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPE_LABELS: Record<AuditEntityType, string> = {
  client: "Cliente",
  matter: "Atendimento",
  form: "Formulário",
  collection_link: "Link de coleta",
  submission: "Resposta",
  file: "Arquivo",
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  "client.created": "Cliente criado",
  "client.updated": "Cliente atualizado",
  "client.archived": "Cliente arquivado",
  "client.restored": "Cliente restaurado",
  "matter.created": "Atendimento criado",
  "matter.updated": "Atendimento atualizado",
  "matter.status_changed": "Status do atendimento alterado",
  "matter.archived": "Atendimento arquivado",
  "form.created": "Formulário criado",
  "form.updated": "Formulário atualizado",
  "form.published": "Formulário publicado",
  "form.archived": "Formulário arquivado",
  "collection_link.created": "Link de coleta criado",
  "collection_link.revoked": "Link de coleta revogado",
  "submission.received": "Resposta recebida",
  "file.downloaded": "Arquivo baixado",
};

export const AUDIT_ENTITY_FIELDS = {
  client: [
    "personType",
    "name",
    "email",
    "phone",
    "document",
    "notes",
    "archivedAt",
  ],
  matter: [
    "clientId",
    "title",
    "description",
    "area",
    "status",
    "closedAt",
    "archivedAt",
  ],
  form: ["name", "description", "area", "status"],
  collection_link: ["matterId", "formVersionId", "expiresAt", "status"],
  // Eventos sem valores: respostas e arquivos nunca expõem conteúdo, nomes ou PII.
  submission: [],
  file: [],
} as const satisfies Record<AuditEntityType, readonly string[]>;

export const AUDIT_FIELD_LABELS: Record<string, string> = {
  personType: "Tipo de pessoa",
  name: "Nome",
  email: "E-mail",
  phone: "Telefone",
  document: "Documento",
  notes: "Observações",
  archivedAt: "Arquivamento",
  clientId: "Cliente",
  title: "Título",
  description: "Descrição",
  area: "Área",
  status: "Status",
  closedAt: "Conclusão",
  matterId: "Atendimento",
  formVersionId: "Versão do formulário",
  expiresAt: "Expiração",
};

function valuesEqual(before: unknown, after: unknown): boolean {
  if (before instanceof Date && after instanceof Date) {
    return before.getTime() === after.getTime();
  }

  return Object.is(before, after);
}

/**
 * Calcula apenas os nomes dos campos alterados, sem nunca expor valores.
 * Ordena os nomes para gerar um registro determinístico.
 */
export function diffChangedFields(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown>,
): string[] {
  const keys = Object.keys(after).filter((key) => after[key] !== undefined);

  if (!before) {
    return keys.sort();
  }

  return keys.filter((key) => !valuesEqual(before[key], after[key])).sort();
}
