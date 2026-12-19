import "dotenv/config";
import { prismaBase } from "../lib/prisma";

async function main() {
  await prismaBase.$connect();
  console.log("Seed concluído: nenhum dado inicial definido.");
}

main()
  .catch((error: unknown) => {
    console.error("Erro ao executar o seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prismaBase.$disconnect();
  });
