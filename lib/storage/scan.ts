import type { UploadedFileScanStatusValue } from "@/lib/storage/scan-status";

export type ScanFileInput = {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
};

/**
 * Hook de varredura antivírus no pipeline de finalização de upload.
 *
 * Padrão no-op: nenhum scanner real é executado nesta fase; o arquivo fica
 * com scanStatus "NAO_VERIFICADO" e é baixável com aviso visível no CRM.
 * A implementação real/decisão final pertence à tarefa 009/piloto.
 */
export async function scanFile(
  input: ScanFileInput,
): Promise<UploadedFileScanStatusValue> {
  void input;
  return "NAO_VERIFICADO";
}
