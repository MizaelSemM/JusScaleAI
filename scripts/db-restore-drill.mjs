#!/usr/bin/env node
/**
 * Ensaio local de backup e restauração (RNF-11 / tarefa 1.6).
 *
 * Segurança:
 * - só roda contra PostgreSQL local (`DATABASE_URL` de `.env`);
 * - nunca imprime usuário, senha ou URL completa;
 * - nunca apaga bancos: cria um banco novo `jusscale_restore_verify_<timestamp>`
 *   e falha se ele já existir;
 * - o dump e o relatório ficam em `.data/backups/` (ignorado pelo git).
 *
 * Fluxo: pg_dump custom-format via container Docker -> cria banco de
 * verificação -> pg_restore -> compara tabelas, contagens de linhas,
 * migrations aplicadas e triggers (incluindo definições) entre origem e
 * restauração. Uso: `npm run db:restore-drill`.
 */
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { Client } from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env"), quiet: true });

function fail(message) {
  console.error(`Erro: ${message}`);
  process.exit(1);
}

function parseLocalDatabase(rawValue) {
  const raw = rawValue?.trim();

  if (!raw) {
    throw new Error("DATABASE_URL não configurada em .env.");
  }

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("DATABASE_URL não é uma URL válida.");
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL deve ser PostgreSQL.");
  }

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isLocal =
    host === "localhost" || host === "127.0.0.1" || host === "::1";

  if (!isLocal) {
    throw new Error(
      "O ensaio de restauração só pode rodar contra banco local; o alvo configurado não é local. Nunca aponte este script para piloto/produção.",
    );
  }

  const user = decodeURIComponent(url.username || "jusscale");
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  const port = url.port || "5432";

  if (!database) {
    throw new Error("DATABASE_URL deve informar o nome do banco.");
  }

  if (
    !/^[A-Za-z_][A-Za-z0-9_]*$/.test(user) ||
    !/^[A-Za-z_][A-Za-z0-9_]*$/.test(database)
  ) {
    throw new Error(
      "Usuário ou nome do banco contém caracteres não suportados pelo ensaio.",
    );
  }

  return {
    url: url.toString(),
    host,
    port,
    user,
    database,
    sanitized: `${host}:${port}/${database}`,
  };
}

function runDocker(args, inputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", args, {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));

    if (inputPath) {
      const stream = createReadStream(inputPath);
      stream.on("error", (error) => {
        child.kill();
        reject(error);
      });
      stream.pipe(child.stdin);
      child.stdin.on("error", () => undefined);
    } else {
      child.stdin.end();
    }
  });
}

async function dumpDatabase(container, database, outputPath) {
  const child = spawn(
    "docker",
    [
      "exec",
      container,
      "pg_dump",
      "-U",
      database.user,
      "-d",
      database.database,
      "--format=custom",
      "--no-owner",
      "--no-privileges",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const exitPromise = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });

  const [, exitCode] = await Promise.all([
    pipeline(child.stdout, createWriteStream(outputPath)),
    exitPromise,
  ]);

  if (exitCode !== 0) {
    throw new Error(`pg_dump falhou (código ${exitCode}): ${stderr.trim()}`);
  }
}

async function snapshot(client) {
  const tablesResult = await client.query(
    `select table_name
       from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
      order by table_name`,
  );
  const tables = tablesResult.rows.map((row) => row.table_name);
  const rowCounts = {};

  for (const table of tables) {
    const quoted = `"${table.replaceAll('"', '""')}"`;
    const result = await client.query(
      `select count(*)::int as count from ${quoted}`,
    );
    rowCounts[table] = result.rows[0].count;
  }

  const migrationsResult = await client.query(
    `select migration_name
       from "_prisma_migrations"
      where finished_at is not null
      order by migration_name`,
  );

  const triggersResult = await client.query(
    `select c.relname || ':' || t.tgname as id,
            pg_get_triggerdef(t.oid) as definition
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and not t.tgisinternal
      order by 1`,
  );

  return {
    tables,
    rowCounts,
    migrations: migrationsResult.rows.map((row) => row.migration_name),
    triggers: triggersResult.rows.map((row) => `${row.id} ${row.definition}`),
  };
}

async function main() {
  let source;
  try {
    source = parseLocalDatabase(process.env.DATABASE_URL);
  } catch (error) {
    fail(error instanceof Error ? error.message : "DATABASE_URL inválida.");
  }

  const container =
    process.env.DRILL_DOCKER_CONTAINER?.trim() || "jusscale-postgres";
  const inspected = await runDocker([
    "inspect",
    "-f",
    "{{.State.Running}}",
    container,
  ]);

  if (inspected.code !== 0 || inspected.stdout.trim() !== "true") {
    fail(
      `container Docker "${container}" não está em execução; suba o Postgres local com "docker compose up -d".`,
    );
  }

  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z")
    .toLowerCase();
  const verifyDatabase = `${source.database}_restore_verify_${stamp}`.slice(
    0,
    63,
  );
  const backupDir = path.join(root, ".data", "backups");
  mkdirSync(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, `${source.database}-${stamp}.dump`);
  const reportPath = path.join(
    backupDir,
    `${source.database}-${stamp}.restore-report.json`,
  );

  if (existsSync(backupPath)) {
    fail(`O arquivo de backup já existe: ${path.relative(root, backupPath)}`);
  }

  const existsResult = await runDocker([
    "exec",
    container,
    "psql",
    "-U",
    source.user,
    "-d",
    "postgres",
    "-Atc",
    `select 1 from pg_database where datname = '${verifyDatabase}'`,
  ]);

  if (existsResult.code !== 0) {
    fail(
      `Não foi possível consultar os bancos no container: ${existsResult.stderr.trim()}`,
    );
  }

  if (existsResult.stdout.trim() === "1") {
    fail(
      `O banco de verificação ${verifyDatabase} já existe; o ensaio não apaga bancos. Rode novamente em outro segundo ou remova-o manualmente após confirmação.`,
    );
  }

  console.log(`Origem: ${source.sanitized} (banco local)`);
  console.log("1/4 Gerando backup lógico (pg_dump custom-format)...");
  try {
    await dumpDatabase(container, source, backupPath);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Falha no pg_dump.");
  }

  const backupBytes = statSync(backupPath).size;
  if (backupBytes === 0) {
    fail("O dump saiu vazio.");
  }
  const backupSha256 = createHash("sha256")
    .update(readFileSync(backupPath))
    .digest("hex");

  console.log(`2/4 Criando banco de verificação ${verifyDatabase}...`);
  const createResult = await runDocker([
    "exec",
    container,
    "createdb",
    "-U",
    source.user,
    verifyDatabase,
  ]);
  if (createResult.code !== 0) {
    fail(`Falha ao criar ${verifyDatabase}: ${createResult.stderr.trim()}`);
  }

  console.log("3/4 Restaurando backup no banco de verificação...");
  const restoreResult = await runDocker(
    [
      "exec",
      "-i",
      container,
      "pg_restore",
      "-U",
      source.user,
      "-d",
      verifyDatabase,
      "--no-owner",
      "--no-privileges",
      "--exit-on-error",
    ],
    backupPath,
  );
  if (restoreResult.code !== 0) {
    fail(
      `Falha no pg_restore: ${restoreResult.stderr.trim() || restoreResult.stdout.trim()}`,
    );
  }

  console.log("4/4 Comparando origem e restauração...");
  const sourceUrl = new URL(source.url);
  const restoredUrl = new URL(source.url);
  restoredUrl.pathname = `/${verifyDatabase}`;

  const sourceClient = new Client({ connectionString: sourceUrl.toString() });
  const restoredClient = new Client({
    connectionString: restoredUrl.toString(),
  });

  try {
    await Promise.all([sourceClient.connect(), restoredClient.connect()]);
    const [sourceSnapshot, restoredSnapshot] = await Promise.all([
      snapshot(sourceClient),
      snapshot(restoredClient),
    ]);

    const tablesMatched =
      JSON.stringify(sourceSnapshot.tables) ===
      JSON.stringify(restoredSnapshot.tables);
    const rowCountsMatched =
      JSON.stringify(sourceSnapshot.rowCounts) ===
      JSON.stringify(restoredSnapshot.rowCounts);
    const migrationsMatched =
      JSON.stringify(sourceSnapshot.migrations) ===
      JSON.stringify(restoredSnapshot.migrations);
    const triggersMatched =
      JSON.stringify(sourceSnapshot.triggers) ===
      JSON.stringify(restoredSnapshot.triggers);

    const sourceTotalRows = Object.values(sourceSnapshot.rowCounts).reduce(
      (sum, count) => sum + count,
      0,
    );
    const restoredTotalRows = Object.values(restoredSnapshot.rowCounts).reduce(
      (sum, count) => sum + count,
      0,
    );

    const verified =
      tablesMatched &&
      rowCountsMatched &&
      migrationsMatched &&
      triggersMatched &&
      sourceTotalRows === restoredTotalRows;

    const report = {
      ranAt: new Date().toISOString(),
      source: source.sanitized,
      backupFile: path.relative(root, backupPath),
      backupSizeBytes: backupBytes,
      backupSha256,
      verifyDatabase,
      tables: {
        count: restoredSnapshot.tables.length,
        matched: tablesMatched,
      },
      rows: {
        source: sourceTotalRows,
        restored: restoredTotalRows,
        matched: rowCountsMatched,
      },
      migrations: {
        count: restoredSnapshot.migrations.length,
        matched: migrationsMatched,
      },
      triggers: {
        count: restoredSnapshot.triggers.length,
        matched: triggersMatched,
      },
      verified,
    };
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

    console.log(
      `Backup: ${path.relative(root, backupPath)} (${backupBytes} bytes)`,
    );
    console.log(`SHA-256: ${backupSha256}`);
    console.log(`Banco de verificação: ${verifyDatabase}`);
    console.log(
      `Tabelas: ${restoredSnapshot.tables.length} (${tablesMatched ? "iguais" : "DIVERGENTES"}) | linhas: ${restoredTotalRows} (${rowCountsMatched ? "iguais" : "DIVERGENTES"}) | migrations: ${restoredSnapshot.migrations.length} (${migrationsMatched ? "iguais" : "DIVERGENTES"}) | triggers: ${restoredSnapshot.triggers.length} (${triggersMatched ? "iguais" : "DIVERGENTES"})`,
    );
    console.log(`Relatório: ${path.relative(root, reportPath)}`);

    if (!verified) {
      fail(
        "A restauração divergiu da origem; veja o relatório em .data/backups/.",
      );
    }

    console.log(
      "OK: restauração verificada com sucesso. O banco de verificação foi preservado (nada foi apagado).",
    );
  } finally {
    await Promise.all([
      sourceClient.end().catch(() => undefined),
      restoredClient.end().catch(() => undefined),
    ]);
  }
}

main().catch((error) => {
  console.error(
    `Erro inesperado no ensaio de restauração: ${
      error instanceof Error ? error.message : "erro desconhecido"
    }`,
  );
  process.exitCode = 1;
});
