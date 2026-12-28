#!/usr/bin/env node
/**
 * Verificação somente leitura do banco de piloto:
 * - recusa qualquer conta demo (e-mail/nome com "demo" ou organização "demo");
 * - recusa resíduos de E2E (`@e2e.jusscale.test` / organizações `[E2E]`).
 *
 * Uso: `npm run db:check-pilot` (lê `.env.pilot` por padrão) ou
 * `PILOT_ENV_FILE=outro.env npm run db:check-pilot`.
 * Nunca imprime credenciais nem dados pessoais.
 */
import fs from "node:fs";
import dotenv from "dotenv";
import { Client } from "pg";

const envFile = process.env.PILOT_ENV_FILE?.trim() || ".env.pilot";

if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile, override: true, quiet: true });
} else if (!process.env.DATABASE_URL) {
  console.error(
    `Arquivo ${envFile} não encontrado e DATABASE_URL não definida. Configure o ambiente de piloto antes de verificar.`,
  );
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  console.error("DATABASE_URL do piloto não configurada.");
  process.exit(1);
}

function sanitizedTarget(raw) {
  try {
    const url = new URL(raw);
    const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    return `${url.hostname.toLowerCase()}:${url.port || "5432"}/${database}`;
  } catch {
    return "(URL inválida)";
  }
}

let target;
try {
  target = new URL(databaseUrl);
} catch {
  console.error("DATABASE_URL do piloto não é uma URL válida.");
  process.exit(1);
}

if (target.protocol !== "postgres:" && target.protocol !== "postgresql:") {
  console.error("DATABASE_URL do piloto deve ser PostgreSQL.");
  process.exit(1);
}

const host = target.hostname.toLowerCase().replace(/^\[|\]$/g, "");
const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";

const client = new Client({
  connectionString: databaseUrl,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

try {
  await client.connect();

  const demoUsers = await client.query(
    `select count(*)::int as count
       from users
      where lower(email) like '%demo%'
         or lower(name) like '%demo%'`,
  );
  const demoOrganizations = await client.query(
    `select count(*)::int as count
       from organizations
      where lower(name) like '%demo%'`,
  );
  const e2eUsers = await client.query(
    `select count(*)::int as count
       from users
      where lower(email) like '%@e2e.jusscale.test'`,
  );
  const e2eOrganizations = await client.query(
    `select count(*)::int as count
       from organizations
      where name like '[E2E]%'`,
  );

  const counts = {
    demoUsers: demoUsers.rows[0].count,
    demoOrganizations: demoOrganizations.rows[0].count,
    e2eUsers: e2eUsers.rows[0].count,
    e2eOrganizations: e2eOrganizations.rows[0].count,
  };

  console.log(`Banco de piloto verificado: ${sanitizedTarget(databaseUrl)}`);
  console.log(
    `Contas demo: ${counts.demoUsers} usuário(s), ${counts.demoOrganizations} organização(ões).`,
  );
  console.log(
    `Resíduos E2E: ${counts.e2eUsers} usuário(s), ${counts.e2eOrganizations} organização(ões).`,
  );

  if (Object.values(counts).some((count) => count > 0)) {
    console.error(
      "Falha: o banco de piloto não pode conter conta demo nem resíduos de E2E.",
    );
    process.exitCode = 1;
  } else {
    console.log(
      "OK: nenhuma conta demo ou resíduo E2E encontrado no banco de piloto.",
    );
  }
} catch (error) {
  console.error(
    `Falha ao verificar o banco de piloto: ${
      error instanceof Error ? error.message : "erro desconhecido"
    }`,
  );
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
