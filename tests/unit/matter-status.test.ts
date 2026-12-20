import { describe, expect, it } from "vitest";
import {
  getNextMatterStatuses,
  isValidMatterStatusTransition,
  MATTER_STATUS_LABELS,
  MATTER_STATUS_VALUES,
  type MatterStatusValue,
} from "@/lib/matter-status";

describe("máquina de status do atendimento", () => {
  it("define rótulos para todos os status", () => {
    expect(MATTER_STATUS_VALUES).toEqual([
      "ABERTO",
      "EM_ANDAMENTO",
      "AGUARDANDO_CLIENTE",
      "CONCLUIDO",
      "ARQUIVADO",
    ]);
    expect(Object.keys(MATTER_STATUS_LABELS)).toEqual(
      expect.arrayContaining([...MATTER_STATUS_VALUES]),
    );
    expect(MATTER_STATUS_LABELS.ABERTO).toBe("Aberto");
    expect(MATTER_STATUS_LABELS.EM_ANDAMENTO).toBe("Em andamento");
    expect(MATTER_STATUS_LABELS.AGUARDANDO_CLIENTE).toBe("Aguardando cliente");
    expect(MATTER_STATUS_LABELS.CONCLUIDO).toBe("Concluído");
    expect(MATTER_STATUS_LABELS.ARQUIVADO).toBe("Arquivado");
  });

  it("permite apenas transições válidas entre status operacionais", () => {
    const validTransitions: Array<[MatterStatusValue, MatterStatusValue]> = [
      ["ABERTO", "EM_ANDAMENTO"],
      ["ABERTO", "AGUARDANDO_CLIENTE"],
      ["ABERTO", "CONCLUIDO"],
      ["EM_ANDAMENTO", "AGUARDANDO_CLIENTE"],
      ["EM_ANDAMENTO", "CONCLUIDO"],
      ["AGUARDANDO_CLIENTE", "EM_ANDAMENTO"],
      ["AGUARDANDO_CLIENTE", "CONCLUIDO"],
      ["CONCLUIDO", "EM_ANDAMENTO"],
    ];

    for (const [from, to] of validTransitions) {
      expect(isValidMatterStatusTransition(from, to), `${from} → ${to}`).toBe(
        true,
      );
    }
  });

  it("rejeita transições inválidas, repetidas e envolvendo ARQUIVADO", () => {
    const invalidTransitions: Array<[MatterStatusValue, MatterStatusValue]> = [
      ["ABERTO", "ABERTO"],
      ["EM_ANDAMENTO", "ABERTO"],
      ["AGUARDANDO_CLIENTE", "ABERTO"],
      ["CONCLUIDO", "ABERTO"],
      ["CONCLUIDO", "AGUARDANDO_CLIENTE"],
      ["CONCLUIDO", "CONCLUIDO"],
      ["ABERTO", "ARQUIVADO"],
      ["EM_ANDAMENTO", "ARQUIVADO"],
      ["CONCLUIDO", "ARQUIVADO"],
      ["ARQUIVADO", "ABERTO"],
      ["ARQUIVADO", "EM_ANDAMENTO"],
      ["ARQUIVADO", "ARQUIVADO"],
    ];

    for (const [from, to] of invalidTransitions) {
      expect(isValidMatterStatusTransition(from, to), `${from} → ${to}`).toBe(
        false,
      );
    }
  });

  it("expõe os próximos status permitidos e trata ARQUIVADO como terminal", () => {
    expect(getNextMatterStatuses("ABERTO")).toEqual([
      "EM_ANDAMENTO",
      "AGUARDANDO_CLIENTE",
      "CONCLUIDO",
    ]);
    expect(getNextMatterStatuses("EM_ANDAMENTO")).toEqual([
      "AGUARDANDO_CLIENTE",
      "CONCLUIDO",
    ]);
    expect(getNextMatterStatuses("AGUARDANDO_CLIENTE")).toEqual([
      "EM_ANDAMENTO",
      "CONCLUIDO",
    ]);
    expect(getNextMatterStatuses("CONCLUIDO")).toEqual(["EM_ANDAMENTO"]);
    expect(getNextMatterStatuses("ARQUIVADO")).toEqual([]);
  });
});
