export type DatabaseTarget = {
  host: string;
  port: string;
  database: string;
  /** Identidade sem credenciais: host:porta/banco. */
  identity: string;
};

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

/**
 * Extrai a identidade canônica de um banco PostgreSQL sem expor usuário,
 * senha ou query string. Usado por guardas de seed/testes e por scripts de
 * diagnóstico de ambiente.
 */
export function parseDatabaseTarget(
  rawValue: string | null | undefined,
  label = "DATABASE_URL",
): DatabaseTarget {
  const raw = rawValue?.trim();

  if (!raw) {
    throw new Error(`${label} não configurada.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} deve ser uma URL PostgreSQL válida.`);
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`${label} deve ser uma URL PostgreSQL válida.`);
  }

  const host = normalizeHost(parsed.hostname);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));

  if (!host || !database) {
    throw new Error(`${label} deve informar host e nome do banco.`);
  }

  const port = parsed.port || "5432";

  return {
    host,
    port,
    database,
    identity: `${host}:${port}/${database}`,
  };
}

export function isLocalDatabaseHost(host: string): boolean {
  return LOCAL_HOSTS.has(normalizeHost(host));
}

/**
 * Testes e seed só podem rodar contra o PostgreSQL local de desenvolvimento/
 * testes. Bancos de piloto/produção (ex.: Supabase) são recusados sempre,
 * independentemente de NODE_ENV, para evitar mutações acidentais em dados
 * reais.
 */
export function assertLocalDatabaseTarget(
  rawValue: string | null | undefined,
  label = "DATABASE_URL",
): DatabaseTarget {
  const target = parseDatabaseTarget(rawValue, label);

  if (!isLocalDatabaseHost(target.host)) {
    throw new Error(
      `${label} aponta para banco não local (${target.identity}). Testes e seed só podem usar o PostgreSQL local de desenvolvimento/testes; o banco de piloto/produção é proibido.`,
    );
  }

  return target;
}
