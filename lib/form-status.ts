import type { FormStatus } from "@/lib/generated/prisma/enums";

export const FORM_STATUS_VALUES = [
  "RASCUNHO",
  "PUBLICADO",
  "ARQUIVADO",
] as const satisfies readonly FormStatus[];

export type FormStatusValue = (typeof FORM_STATUS_VALUES)[number];

export const FORM_STATUS_LABELS: Record<FormStatusValue, string> = {
  RASCUNHO: "Rascunho",
  PUBLICADO: "Publicado",
  ARQUIVADO: "Arquivado",
};
