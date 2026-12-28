#!/usr/bin/env node
/**
 * Pré-voo do ambiente de piloto (somente leitura no banco).
 *
 * Objetivo: validar o `.env.pilot` e confirmar que o projeto Supabase novo
 * está vazio ANTES de rodar migrations. Nunca imprime segredos/URLs completas
 * e nunca altera dados: a conexão roda em transação READ ONLY.
 *
 * Uso: `npm run db:pilot-preflight` (lê `.env.pilot` por padrão) ou
 * `PILOT_ENV_FILE=outro.env npm run db:pilot-preflight`.
 */
import fs from "node:fs";
import dotenv from "dotenv";
import { Client } from "pg";

const envFile = process.env.PILOT_ENV_FILE?.trim() || ".env.pilot";
const failures = [];
const warnings = [];
const passes = [];

function pass(label) {
  passes.push(label);
}
function warn(label) {
  warnings.push(label);
}
function fail(label) {
  failures.push(label);
}

function isPlaceholder(value) {
  return /^<.*>$/.test(value.trim()) || value.includes("troque-por");
}

function parseUrl(value, label) {
  if (!value?.trim()) {
    fail(`${label} ausente em ${envFile}.`);
    return null;
  }
  if (isPlaceholder(value)) {
    fail(`${label} ainda contém placeholder em ${envFile}.`);
    return null;
  }
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      fail(`${label} deve ser uma URL PostgreSQL.`);
      return null;
    }
    if (!url.hostname || !url.pathname.replace(/^\/+/, "")) {
      fail(`${label} deve informar host e banco.`);
      return null;
    }
    return url;
  } catch {
    fail(`${label} não é uma URL válida.`);
    return null;
  }
}

function databaseIdentity(url) {
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const port = url.port || "5432";
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  return `${host}:${port}/${database}`;
}

function isLocalHost(host) {
  return ["localhost", "127.0.0.1", "::1"].includes(
    host.toLowerCase().replace(/^\[|\]$/g, ""),
  );
}

function projectRefFromDatabaseUrl(url) {
  const host = url.hostname.toLowerCase();
  const direct = host.match(/^db\.([a-z0-9]+)\.supabase\.co$/);
  if (direct) return direct[1];
  const poolerUser = decodeURIComponent(url.username || "");
  const pooler = poolerUser.match(/^postgres\.([a-z0-9]+)$/);
  if (pooler && host.endsWith(".pooler.supabase.com")) return pooler[1];
  return null;
}

function projectRefFromStorageEndpoint(raw) {
  if (!raw) return null;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    const direct = host.match(/^([a-z0-9]+)\.storage\.supabase\.co$/);
    if (direct) return direct[1];
    const legacy = host.match(/^([a-z0-9]+)\.supabase\.co$/);
    if (legacy) return legacy[1];
  } catch {
    return null;
  }
  return null;
}

if (!fs.existsSync(envFile)) {
  fail(
    `Arquivo ${envFile} não encontrado. Copie .env.pilot.example e preencha com o projeto Supabase novo.`,
  );
}

let env = {};
if (fs.existsSync(envFile)) {
  env = dotenv.parse(fs.readFileSync(envFile));
  pass(`Arquivo de ambiente localizado: ${envFile}`);
}

const databaseUrl = parseUrl(env.DATABASE_URL, "DATABASE_URL");
const directUrl = parseUrl(env.DIRECT_URL, "DIRECT_URL");

if (databaseUrl) {
  if (isLocalHost(databaseUrl.hostname)) {
    fail(
      "DATABASE_URL aponta para host local; o piloto deve usar o Supabase novo.",
    );
  } else {
    pass(`DATABASE_URL remota: ${databaseIdentity(databaseUrl)}`);
  }
}
if (directUrl) {
  if (isLocalHost(directUrl.hostname)) {
    fail(
      "DIRECT_URL aponta para host local; o piloto deve usar o Supabase novo.",
    );
  } else {
    pass(`DIRECT_URL remota: ${databaseIdentity(directUrl)}`);
  }
}

// Impede apontar o piloto para o banco local ou reutilizar o banco de dev.
if (
  databaseUrl &&
  directUrl &&
  databaseIdentity(databaseUrl) === databaseIdentity(directUrl)
) {
  warn(
    "DATABASE_URL e DIRECT_URL usam a mesma identidade; confirme se a URL de runtime deveria ser o pooler (6543).",
  );
}

if (fs.existsSync(".env")) {
  const dev = dotenv.parse(fs.readFileSync(".env"));
  const devUrls = [dev.DATABASE_URL, dev.DIRECT_URL]
    .map((value) => {
      try {
        return new URL(value);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  const pilotUrls = [databaseUrl, directUrl].filter(Boolean);
  for (const pilot of pilotUrls) {
    for (const local of devUrls) {
      if (databaseIdentity(pilot) === databaseIdentity(local)) {
        fail(
          `${envFile} reutiliza o mesmo banco do .env de desenvolvimento (${databaseIdentity(pilot)}).`,
        );
      }
    }
  }
}

const authSecret = (env.BETTER_AUTH_SECRET || "").trim();
if (authSecret.length < 32 || isPlaceholder(authSecret)) {
  fail(
    "BETTER_AUTH_SECRET deve ter ao menos 32 caracteres e não ser placeholder.",
  );
} else {
  pass("BETTER_AUTH_SECRET configurado (>= 32 caracteres, valor oculto).");
}

try {
  const authUrl = new URL((env.BETTER_AUTH_URL || "").trim());
  if (!["https:", "http:"].includes(authUrl.protocol)) {
    fail("BETTER_AUTH_URL deve ser http(s).");
  } else if (authUrl.protocol !== "https:" || isLocalHost(authUrl.hostname)) {
    fail("BETTER_AUTH_URL de piloto deve ser uma URL pública HTTPS.");
  } else {
    pass(`BETTER_AUTH_URL configurada: ${authUrl.origin}`);
  }
} catch {
  fail("BETTER_AUTH_URL não é uma URL válida.");
}

if (!env.RESEND_API_KEY?.trim() || isPlaceholder(env.RESEND_API_KEY)) {
  fail("RESEND_API_KEY é obrigatória para runtime de produção.");
} else {
  pass("RESEND_API_KEY configurada (valor oculto).");
}

if (!env.EMAIL_FROM?.trim() || isPlaceholder(env.EMAIL_FROM)) {
  fail("EMAIL_FROM deve ser informado.");
} else {
  pass("EMAIL_FROM informado.");
  if (env.EMAIL_FROM.includes("onboarding@resend.dev")) {
    warn(
      "EMAIL_FROM usa onboarding@resend.dev; para o piloto, valide um domínio remetente no Resend.",
    );
  }
}

const rateLimitSalt = (env.RATE_LIMIT_SALT || "").trim();
if (rateLimitSalt.length < 32 || isPlaceholder(rateLimitSalt)) {
  fail(
    "RATE_LIMIT_SALT deve ter ao menos 32 caracteres e não ser placeholder.",
  );
} else {
  pass("RATE_LIMIT_SALT configurado (>= 32 caracteres, valor oculto).");
}

const storageKeys = [
  "STORAGE_S3_ENDPOINT",
  "STORAGE_S3_BUCKET",
  "STORAGE_S3_ACCESS_KEY_ID",
  "STORAGE_S3_SECRET_ACCESS_KEY",
];
const missingStorage = storageKeys.filter(
  (key) => !env[key]?.trim() || isPlaceholder(env[key]),
);
if (missingStorage.length > 0) {
  fail(`Storage privado incompleto: falta(m) ${missingStorage.join(", ")}.`);
} else {
  pass("Cinco variáveis STORAGE_S3_* preenchidas (valores ocultos).");
}

if (!env.STORAGE_S3_REGION?.trim() || isPlaceholder(env.STORAGE_S3_REGION)) {
  fail("STORAGE_S3_REGION deve ser informada (ex.: sa-east-1).");
}

if (env.STORAGE_S3_ENDPOINT?.trim()) {
  try {
    const endpoint = new URL(env.STORAGE_S3_ENDPOINT);
    if (endpoint.protocol !== "https:" || isLocalHost(endpoint.hostname)) {
      fail("STORAGE_S3_ENDPOINT de piloto deve ser HTTPS público.");
    } else {
      pass(
        `STORAGE_S3_ENDPOINT configurado: ${endpoint.origin}${endpoint.pathname}`,
      );
    }
  } catch {
    fail("STORAGE_S3_ENDPOINT não é uma URL válida.");
  }
}

const refs = new Map();
if (databaseUrl) {
  const ref = projectRefFromDatabaseUrl(databaseUrl);
  if (ref) refs.set("DATABASE_URL", ref);
}
if (directUrl) {
  const ref = projectRefFromDatabaseUrl(directUrl);
  if (ref) refs.set("DIRECT_URL", ref);
}
const storageRef = projectRefFromStorageEndpoint(env.STORAGE_S3_ENDPOINT);
if (storageRef) refs.set("STORAGE_S3_ENDPOINT", storageRef);

if (refs.size > 1) {
  const uniqueRefs = new Set(refs.values());
  if (uniqueRefs.size > 1) {
    fail(
      `Referências de projeto Supabase divergentes: ${[...refs.entries()]
        .map(([key, ref]) => `${key}=${ref}`)
        .join(", ")}.`,
    );
  } else {
    pass(
      `Referência do projeto Supabase consistente entre as URLs: ${[...uniqueRefs][0]}`,
    );
  }
}

if (!env.SENTRY_DSN?.trim() && !env.NEXT_PUBLIC_SENTRY_DSN?.trim()) {
  warn(
    "Sentry sem DSN configurado; esperado apenas se o piloto for subir sem observabilidade.",
  );
}
if (env.NEXT_PUBLIC_SENTRY_DSN?.trim() && !env.SENTRY_DSN?.trim()) {
  warn(
    "Apenas NEXT_PUBLIC_SENTRY_DSN foi configurado; o SDK do servidor ficará desligado.",
  );
}

if (failures.length === 0 && databaseUrl) {
  const client = new Client({
    connectionString: env.DATABASE_URL.trim(),
    ssl: isLocalHost(databaseUrl.hostname)
      ? undefined
      : { rejectUnauthorized: false },
  });
  try {
    await client.connect();
    await client.query("BEGIN TRANSACTION READ ONLY");
    await client.query("SET LOCAL statement_timeout = '15000'");

    const tables = await client.query(
      `select table_name
         from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE'
        order by table_name`,
    );
    if (tables.rows.length === 0) {
      pass("Banco do piloto vazio no schema public (pronto para migrations).");
    } else {
      const names = tables.rows.map((row) => row.table_name);
      fail(
        `Banco do piloto NÃO está vazio no schema public (${names.length} tabela(s): ${names.join(", ")}). Use um projeto Supabase novo; não aplique migrations nem apague dados sem confirmação.`,
      );
    }

    const bucket = env.STORAGE_S3_BUCKET?.trim();
    if (bucket) {
      try {
        const bucketResult = await client.query(
          "select id, public from storage.buckets where id = $1",
          [bucket],
        );
        if (bucketResult.rows.length === 0) {
          fail(`Bucket "${bucket}" não existe no Storage do projeto novo.`);
        } else if (bucketResult.rows[0].public === true) {
          fail(
            `Bucket "${bucket}" está marcado como público; recrie-o como privado.`,
          );
        } else {
          pass(`Bucket privado "${bucket}" encontrado (public=false).`);
        }
      } catch {
        warn(
          `Não foi possível consultar storage.buckets pelo Postgres para validar o bucket "${bucket}"; confirme no painel que ele existe e é privado.`,
        );
      }
    }
  } catch (error) {
    fail(
      `Não foi possível conectar/consultar o banco de piloto em modo somente leitura: ${
        error instanceof Error ? error.message : "erro desconhecido"
      }`,
    );
  } finally {
    await client.query("ROLLBACK").catch(() => undefined);
    await client.end().catch(() => undefined);
  }
}

console.log(`Pré-voo do piloto (${envFile})`);
for (const label of passes) console.log(`  [OK] ${label}`);
for (const label of warnings) console.log(`  [AVISO] ${label}`);
for (const label of failures) console.log(`  [FALHA] ${label}`);

if (failures.length > 0) {
  console.error(
    `\nPré-voo NÃO passou: ${failures.length} falha(s), ${warnings.length} aviso(s). Nenhuma alteração foi feita.`,
  );
  process.exit(1);
}

console.log(
  `\nPré-voo OK: ${passes.length} verificação(ões), ${warnings.length} aviso(s). Nenhuma alteração foi feita.`,
);
