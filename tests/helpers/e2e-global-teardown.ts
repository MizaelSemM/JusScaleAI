import { rm } from "node:fs/promises";
import { cleanupLeftoverE2eData } from "./e2e-db";

export default async function globalTeardown(): Promise<void> {
  // Recusa executar se E2E_DATABASE_URL não existir ou apontar para o mesmo
  // banco da aplicação; só remove registros marcados como E2E.
  await cleanupLeftoverE2eData();

  const runDir = process.env.E2E_RUN_DIR;
  if (runDir) {
    await rm(runDir, { recursive: true, force: true });
  }
}
