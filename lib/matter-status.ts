import type { MatterStatus } from "@/lib/generated/prisma/enums";

export const MATTER_STATUS_VALUES = [
  "ABERTO",
  "EM_ANDAMENTO",
  "AGUARDANDO_CLIENTE",
  "CONCLUIDO",
  "ARQUIVADO",
] as const satisfies readonly MatterStatus[];

export type MatterStatusValue = (typeof MATTER_STATUS_VALUES)[number];

const MATTER_STATUS_TRANSITIONS: Record<
  MatterStatusValue,
  readonly MatterStatusValue[]
> = {
  ABERTO: ["EM_ANDAMENTO", "AGUARDANDO_CLIENTE", "CONCLUIDO"],
  EM_ANDAMENTO: ["AGUARDANDO_CLIENTE", "CONCLUIDO"],
  AGUARDANDO_CLIENTE: ["EM_ANDAMENTO", "CONCLUIDO"],
  CONCLUIDO: ["EM_ANDAMENTO"],
  ARQUIVADO: [],
};

export const MATTER_STATUS_LABELS: Record<MatterStatusValue, string> = {
  ABERTO: "Aberto",
  EM_ANDAMENTO: "Em andamento",
  AGUARDANDO_CLIENTE: "Aguardando cliente",
  CONCLUIDO: "Concluído",
  ARQUIVADO: "Arquivado",
};

export function isValidMatterStatusTransition(
  from: MatterStatusValue,
  to: MatterStatusValue,
): boolean {
  return from !== to && MATTER_STATUS_TRANSITIONS[from].includes(to);
}

export function getNextMatterStatuses(
  from: MatterStatusValue,
): readonly MatterStatusValue[] {
  return MATTER_STATUS_TRANSITIONS[from];
}
