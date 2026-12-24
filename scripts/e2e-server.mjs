#!/usr/bin/env node
/**
 * Sobe o build local do Next (`next start`) para o E2E, espelhando stdout e
 * stderr para um arquivo temporário que os testes leem para garantir que
 * token, respostas, nomes de arquivo e PII nunca aparecem nos logs do
 * servidor. Repassa SIGTERM/SIGINT para o processo filho.
 *
 * O E2E usa sempre um banco PostgreSQL dedicado (E2E_DATABASE_URL), nunca o
 * banco de desenvolvimento/produção da aplicação. O build de produção
 * (`npm run build`) precisa existir antes do start.
 */
import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, writeSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = process.env.E2E_PORT || "3100";
const logPath = process.env.E2E_SERVER_LOG;

let logFd = null;
if (logPath) {
  mkdirSync(path.dirname(logPath), { recursive: true });
  logFd = openSync(logPath, "a");
}

function writeLog(chunk) {
  if (logFd === null) {
    return;
  }

  try {
    writeSync(logFd, chunk);
  } catch {
    // Falha ao escrever o log de evidência não deve derrubar o servidor.
  }
}

function fail(message) {
  const text = `${message}\n`;
  writeLog(text);
  process.stderr.write(text);
  if (logFd !== null) {
    closeSync(logFd);
    logFd = null;
  }
  process.exit(1);
}

function parsePostgresIdentity(rawValue, label) {
  const raw = rawValue?.trim();
  if (!raw) {
    throw new Error(`${label} não configurada.`);
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} deve ser uma URL PostgreSQL válida.`);
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`${label} deve ser uma URL PostgreSQL válida.`);
  }

  if (!parsed.hostname || parsed.pathname.replace(/^\/+/, "").length === 0) {
    throw new Error(`${label} deve informar host e nome do banco.`);
  }

  const portNumber = parsed.port || "5432";
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  return `${parsed.hostname.toLowerCase()}:${portNumber}/${database}`;
}

function resolveE2eDatabaseUrl() {
  if (process.env.VERCEL_ENV === "production") {
    throw new Error(
      "E2E não é permitido com VERCEL_ENV=production nem contra banco de produção.",
    );
  }

  const e2eUrl = process.env.E2E_DATABASE_URL?.trim();
  if (!e2eUrl) {
    throw new Error(
      "E2E_DATABASE_URL é obrigatória para o E2E. Configure um banco PostgreSQL dedicado; nunca use o banco da aplicação.",
    );
  }

  const e2eIdentity = parsePostgresIdentity(e2eUrl, "E2E_DATABASE_URL");
  for (const appKey of ["DATABASE_URL", "DIRECT_URL"]) {
    const appRaw = process.env[appKey]?.trim();
    if (!appRaw) {
      throw new Error(
        `${appKey} não configurada; não é possível validar que o banco E2E é dedicado.`,
      );
    }

    if (parsePostgresIdentity(appRaw, appKey) === e2eIdentity) {
      throw new Error(
        `E2E_DATABASE_URL aponta para o mesmo banco da aplicação (${appKey}). Use um banco PostgreSQL dedicado ao E2E.`,
      );
    }
  }

  return e2eUrl;
}

let e2eDatabaseUrl;
try {
  e2eDatabaseUrl = resolveE2eDatabaseUrl();
} catch (error) {
  fail(
    `Configuração de banco E2E inválida: ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
}

if (!existsSync(path.join(root, ".next", "BUILD_ID"))) {
  fail(
    "Build de produção ausente (.next/BUILD_ID). Execute `npm run build` antes de rodar o E2E.",
  );
}

const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  cwd: root,
  env: {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: e2eDatabaseUrl,
    DIRECT_URL: e2eDatabaseUrl,
  },
  stdio: ["ignore", "pipe", "pipe"],
});

child.stdout.on("data", (chunk) => {
  writeLog(chunk);
  process.stdout.write(chunk);
});

child.stderr.on("data", (chunk) => {
  writeLog(chunk);
  process.stderr.write(chunk);
});

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  if (!child.killed) {
    child.kill(signal);
  }
}

for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) {
  process.on(signal, () => shutdown("SIGTERM"));
}

child.on("error", (error) => {
  const message = `Falha ao iniciar o servidor E2E: ${error.message}\n`;
  writeLog(message);
  process.stderr.write(message);
  process.exit(1);
});

child.on("close", (code, signal) => {
  if (logFd !== null) {
    closeSync(logFd);
    logFd = null;
  }

  if (signal) {
    process.exit(0);
  }

  process.exit(code ?? 0);
});
