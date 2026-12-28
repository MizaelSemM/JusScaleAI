#!/usr/bin/env node
/**
 * Mostra qual banco será usado pelo app/testes/seed e qual está configurado
 * para o piloto, sem imprimir usuário, senha ou query string. Uso antes de
 * rodar `npm run test`, `npm run e2e` ou `npm run db:seed`.
 */
import fs from "node:fs";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

function describe(rawValue) {
  if (!rawValue || !rawValue.trim()) {
    return "(não configurada)";
  }

  try {
    const url = new URL(rawValue.trim());
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      return "(protocolo inválido)";
    }
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    const port = url.port || "5432";
    const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    const local =
      host === "localhost" || host === "127.0.0.1" || host === "::1";
    return `${host}:${port}/${database} [${local ? "local" : "NÃO LOCAL"}]`;
  } catch {
    return "(URL inválida)";
  }
}

console.log("Ambiente efetivo deste processo (.env + variáveis do shell):");
console.log(`  DATABASE_URL:      ${describe(process.env.DATABASE_URL)}`);
console.log(`  DIRECT_URL:        ${describe(process.env.DIRECT_URL)}`);
console.log(`  E2E_DATABASE_URL:  ${describe(process.env.E2E_DATABASE_URL)}`);

const pilotEnvFile = process.env.PILOT_ENV_FILE?.trim() || ".env.pilot";
if (fs.existsSync(pilotEnvFile)) {
  const parsed = dotenv.parse(fs.readFileSync(pilotEnvFile));
  console.log(`Arquivo de piloto (${pilotEnvFile}):`);
  console.log(`  DATABASE_URL:      ${describe(parsed.DATABASE_URL)}`);
  console.log(`  DIRECT_URL:        ${describe(parsed.DIRECT_URL)}`);
} else {
  console.log(`Arquivo de piloto (${pilotEnvFile}): não encontrado.`);
}

const appHost = (() => {
  try {
    return new URL(process.env.DATABASE_URL ?? "").hostname.toLowerCase();
  } catch {
    return "";
  }
})();

if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(appHost)) {
  console.warn(
    "ATENÇÃO: DATABASE_URL efetiva não é local; `npm run test` e `npm run db:seed` recusarão executar.",
  );
}
