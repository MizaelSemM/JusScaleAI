import "dotenv/config";
import { assertLocalDatabaseTarget } from "../../lib/database-target";

/**
 * Guarda global do Vitest: qualquer execução de testes contra um banco que
 * não seja o PostgreSQL local falha antes de importar serviços e tocar dados.
 * Bancos de piloto/produção (Supabase) nunca podem receber a suíte.
 */
export default function setup(): void {
  assertLocalDatabaseTarget(process.env.DATABASE_URL, "DATABASE_URL");
  assertLocalDatabaseTarget(process.env.DIRECT_URL, "DIRECT_URL");
}
