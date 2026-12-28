import "dotenv/config";
import { assertLocalDatabaseTarget } from "../lib/database-target";
import { prismaBase } from "../lib/prisma";

async function main() {
  // O seed nunca pode rodar contra o banco de piloto/produção e nunca cria
  // conta demo. Os dados iniciais continuam vazios.
  assertLocalDatabaseTarget(process.env.DATABASE_URL, "DATABASE_URL");
  assertLocalDatabaseTarget(process.env.DIRECT_URL, "DIRECT_URL");

  await prismaBase.$connect();
  console.log("Seed concluído: nenhum dado inicial definido (sem conta demo).");
}

main()
  .catch((error: unknown) => {
    console.error("Erro ao executar o seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaBase.$disconnect();
  });
