# Qualidade contínua, Prettier e Sentry sem dados pessoais

## CI (`.github/workflows/ci.yml`)

O workflow roda em `push` para `main`/`001-fundacao-setup`, em pull requests
para `main` e manualmente (`workflow_dispatch`). Permissões são somente leitura
de conteúdo e execuções antigas do mesmo ref são canceladas.

O job sobe um PostgreSQL 17 local como service, aponta `DATABASE_URL`/`DIRECT_URL`
para esse banco (nunca para Supabase/piloto), aplica as migrations e executa,
nesta ordem:

1. `npm ci`
2. `npm run db:deploy`
3. `npm run format:check` (Prettier)
4. `npm run lint` (ESLint, incluindo regras de fronteira/tenant e SQL cru)
5. `npm run typecheck` (`next typegen` + `tsc --noEmit`)
6. `npm run test` (Vitest unitário + integração contra o Postgres do CI)
7. `npm run build` (Next.js em produção)

## Prettier

- Configuração em `.prettierrc.json`: aspas duplas, ponto e vírgula e vírgula
  final.
- `.prettierignore` exclui artefatos gerados/dependências (`.next`, `build`,
  `coverage`, `lib/generated`, `package-lock.json`, `PRD.md`, skills locais) e
  `.data` (backups/restauração locais nunca formatados nem versionados).
- Scripts: `npm run format` para corrigir e `npm run format:check` para validar
  (usado no CI e nas validações das tarefas).

## Sentry sem dados pessoais

Configuração em `lib/sentry.ts`, `sentry.server.config.ts`,
`sentry.edge.config.ts`, `instrumentation.ts`, `instrumentation-client.ts` e
`next.config.ts`, com leitura de ambiente centralizada em `lib/env.ts` /
`lib/env-public.ts`:

- SDK desligado quando o DSN correspondente não está definido; sem tracing
  (`tracesSampleRate: 0`), sem session replay e sem `sendDefaultPii`.
- `dataCollection` do SDK v11 desliga `userInfo`, `cookies`, headers HTTP,
  query params, corpos HTTP, variáveis de stack frames e dados de query do
  banco.
- `beforeSend` (`sanitizeEvent`) remove `user`, `request.data`, cookies, query
  string, headers fora de uma allowlist (`content-type`, `content-length`,
  `accept`, `accept-language`), `contexts`, `tags`, `extra` e `data` de
  breadcrumbs; redige `x-forwarded-for`, `x-real-ip`, `referer`, `cookie` e
  `authorization`; remove o token de coleta de URLs/transações/mensagens
  (`/c/[token]`) inclusive em exceções e `logentry`; limita breadcrumbs a 10.
- `beforeBreadcrumb` também remove dados de requisições HTTP e tokens de
  coleta antes mesmo da sanitização final.
- Upload de sourcemaps está desligado (`sourcemaps.upload: false`), sem envio
  de segredos/token no build.
- `release` opcional vem de `SENTRY_RELEASE` validado em `lib/env.ts`.

Testes em `tests/unit/sentry-sanitize.test.ts` cobrem remoção de usuário,
corpo, query string, cookies, headers sensíveis/IP/referer/user-agent, contexts/
tags/extra, breadcrumbs e tokens de coleta em URLs, transações, exceções e logs.

## Validação local do pipeline

Com `.env` local apontando para o Postgres de desenvolvimento (ver
`npm run db:target`):

```bash
npm run db:deploy
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
```
