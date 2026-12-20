# 001 · Fundação — setup

**Status:** ⏳ Em andamento (Partes A e B concluídas em 19/12/2026; Parte C concluída em 19/12/2026)
**Requisitos:** RF-01…05, RNF-01…04, RNF-08 (seção 16, Fase 1)
**Prioridade:** P0 · **Depende de:** — · **Bloqueia:** 002, 003

## O que fazer

### Parte A — Scaffold

- [x] Inicializar Next.js 16 (App Router, TypeScript, Tailwind 4, ESLint) na raiz, sem `src/`
- [x] Configurar Prettier e scripts npm (`dev`, `build`, `start`, `lint`, `typecheck`, `format`, `format:check`, `test`, `test:watch`, `test:coverage`, `e2e`)
- [x] Instalar e configurar Vitest e Playwright com teste de exemplo em cada
- [x] Inicializar shadcn/ui e adicionar `button`, `input`, `label` e `card`
- [x] Criar pastas vazias da seção 11.2 com `.gitkeep` e `README.md` (stack, estrutura e scripts)

### Parte B — Env, Prisma e Postgres local

- [x] Criar `lib/env.ts` com Zod validando `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e `RESEND_API_KEY` (opcional em dev), com falha rápida no boot, e `.env.example`
- [x] Instalar Prisma 7 com `@prisma/adapter-pg` e `pg`; criar `lib/prisma.ts` exportando `prismaBase`
- [x] Criar `prisma/schema.prisma` com `User`, `Organization`, `Membership` (`OWNER`, `ADMIN`, `MEMBER`) e nomes em snake_case via `@map`
- [x] Criar scripts `db:migrate`, `db:deploy`, `db:seed` e `db:studio`
- [x] Criar `docker-compose.yml` com Postgres local para desenvolvimento e testes

### Parte C — CI, Sentry e documentação .notes/

- [x] `.github/workflows/ci.yml`: Node 24, postgres:17-alpine (jusscale/jusscale/jusscale) com health check pg_isready, npm ci, db:deploy, format:check, lint, typecheck, test e build
- [x] `.github/pull_request_template.md`: resumo, tarefa, checklist de comandos, isolamento/autorização, sem dados pessoais em logs, notas atualizadas
- [x] `.github/dependabot.yml`: npm e github-actions, atualizações semanais
- [x] Sentry (`@sentry/nextjs@^11.28.0`): `instrumentation.ts`, `instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `withSentryConfig` em `next.config.ts`, `sendDefaultPii` equivalente via `dataCollection` desligado, sem replay, beforeSend/beforeBreadcrumb sanitizam PII; variáveis opcionais em `lib/env.ts`/`.env.example`/`.env-public.ts`; build passa sem DSN/token
- [x] `.notes/`: `000-decisoes-tecnicas.md` com D-01 a D-13 pendentes + decisões da parte C; `001-fundacao-setup.md` e `002-auth-multitenant.md` registros datados; `todo.md` atualizado

## Testes automatizados

- [x] Teste unitário de exemplo com Vitest (`tests/unit/utils.test.ts`)
- [x] Testes de validação de ambiente (`tests/unit/env.test.ts`)
- [x] Teste E2E de exemplo com Playwright (`e2e/home.spec.ts`)
- [x] Teste de sanitização PII do Sentry (`tests/unit/sentry-sanitize.test.ts`)

**✅ Critério de aceite (Partes A e B):** `format:check`, `lint`, `typecheck`, `test` e `build` passam; migration aplicada no Postgres local.
**✅ Critério de aceite (Parte C):** CI, template de PR e Dependabot criados e YAML validado; Sentry configurado sem PII e build passa sem DSN/token; `format:check`, `lint`, `typecheck`, `test` e `build` passam; `.notes/` atualizado conforme template da seção 15.2.

---

## 📝 Registro (19/12/2026 — Parte A concluída)

- Scaffold Next.js 16.5.3 (App Router, React 19.3.1, TypeScript, Tailwind CSS 4.3.3, ESLint 10) criado na raiz com alias `@/*`.
- Prettier configurado com `.prettierrc.json` e `.prettierignore`; ESLint integrado ao `eslint-config-prettier`.
- Scripts npm adicionados ao `package.json`, incluindo `typecheck` com `next typegen && tsc --noEmit`.
- Vitest 5.1.2 + `@vitest/coverage-v8` configurados em `vitest.config.ts`; teste de exemplo testa `cn` em `lib/utils.ts`.
- Playwright 1.66.1 configurado em `playwright.config.ts` (projeto Chromium); teste de exemplo em `e2e/home.spec.ts`.
- shadcn/ui inicializado (`components.json`, `radix-nova`) com `components/ui/{button,input,label,card}.tsx` e `lib/utils.ts`.
- Pastas da seção 11.2 criadas com `.gitkeep` (grupos de rota, componentes, subpastas de `lib/` e `server/services/`, `prisma/migrations`, `tests/integration`, `.github/workflows`).
- `README.md` atualizado com stack, estrutura e scripts; decisões registradas em `.notes/000-decisoes-tecnicas.md`.
- Página inicial mínima (`app/page.tsx`) exibe apenas o título "JusScale AI", sem funcionalidade de produto.

---

## 🔄 Atualização (19/12/2026) — Parte B concluída

- `lib/env.ts` criado com Zod 4 (erro rápido com detalhes formatados) e `instrumentation.ts` importando-o no boot do Next; `.env.example` adicionado e liberado no `.gitignore`.
- Prisma 7.10.1 instalado com `@prisma/adapter-pg` e `pg`; `prisma.config.ts` usa `DIRECT_URL` e `lib/prisma.ts` exporta `prismaBase` singleton com `PrismaPg` usando `DATABASE_URL`.
- Schema com `User` (`users`), `Organization` (`organizations`), `Membership` (`memberships`) e enum `membership_role` (`OWNER`, `ADMIN`, `MEMBER`); client gerado em `lib/generated/prisma` (commitado, ignorado por ESLint/Prettier).
- Scripts `db:migrate`, `db:deploy`, `db:seed` e `db:studio` adicionados; `prisma/seed.ts` mínimo e idempotente criado.
- `docker-compose.yml` com `postgres:17-alpine` (`jusscale`/`jusscale`/`jusscale` na porta 5432) subido com Docker.
- Migration `20261219122901_init` criada com `prisma migrate dev --create-only --name init` e aplicada no Postgres local; `prisma migrate deploy` confirmou "No pending migrations to apply"; seed executado com sucesso.
- `prismaBase` validado contra o banco local (`prismaBase.user.count()` retornou 0); tabelas `users`, `organizations`, `memberships`, `_prisma_migrations` e enum `membership_role` conferidos via `psql`.
- Testes unitários de `lib/env.ts` adicionados em `tests/unit/env.test.ts`.

---

## 🔄 Atualização (19/12/2026) — Parte C concluída

- `.github/workflows/ci.yml` criado: Node 24, serviço `postgres:17-alpine` (`jusscale`/`jusscale`/`jusscale`) com health check `pg_isready`, env `DATABASE_URL`/`DIRECT_URL`/`BETTER_AUTH_SECRET`/`BETTER_AUTH_URL`/`EMAIL_FROM`/`RESEND_API_KEY=""`, passos `npm ci` → `db:deploy` → `format:check` → `lint` → `typecheck` → `test` → `build`. YAML validado com `js-yaml`.
- `.github/pull_request_template.md` criado: resumo, tarefa, checklist de comandos, isolamento/autorização verificados, sem dados pessoais em logs, notas atualizadas.
- `.github/dependabot.yml` criado: ecossistemas `npm` e `github-actions`, atualizações semanais, limite de 10 PRs cada.
- Sentry `@sentry/nextjs@^11.28.0` configurado: `instrumentation.ts` (inicia server/edge via `NEXT_RUNTIME`, preserva import de `lib/env`, `onRequestError` com `captureRequestError`), `instrumentation-client.ts` (`onRouterTransitionStart`), `sentry.server.config.ts`, `sentry.edge.config.ts`, `next.config.ts` envolvido por `withSentryConfig`. `dataCollection` tudo desligado (equivalente `sendDefaultPii: false` no SDK v11), `tracesSampleRate: 0`, sem session replay, `beforeSend`/`beforeBreadcrumb` removem `user`, `request.data`, cookies, headers sensíveis, query strings (RNF-09). Sem `SENTRY_DSN` o Sentry fica desligado e o build passa. `NEXT_PUBLIC_SENTRY_DSN` lido via `lib/env-public.ts` (exceção documentada: client não pode ler `lib/env.ts` com segredos de servidor). Teste unitário `tests/unit/sentry-sanitize.test.ts` (8 testes PII).
- `.notes/000-decisoes-tecnicas.md` acrescido (append-only) com D-01 a D-13 status pendente + decisões da parte C.
- `.notes/002-auth-multitenant.md` revisado com registro datado reconciliando pendências da Fase 1.
- `.notes/todo.md` atualizado com Norte, Em Progresso, Backlog em blocos (fases 2 a 8) e Concluído.
- Verificações finais: `format:check`, `lint`, `typecheck`, `test` (10 arquivos / 53 testes) e `build` passando.

---

## 🔄 Atualização (20/12/2026) — Correção da fundação multi-tenant

- Correções P-02/P-08 (multi-organização com validação server-side de Membership e seletor no dashboard), P-05 (bloqueio fail-closed de nested writes e filtros relacionais via metadados reais do Prisma) e P-12 (allowlist mínima de `prismaBase` no ESLint com teste automatizado da fronteira) concluídas em 20/12/2026.
- Verificações: `format:check`, `lint`, `typecheck`, `test` (14 arquivos / 84 testes) e `build` passando; sem migration nova.
- Decisões registradas em `.notes/000-decisoes-tecnicas.md` e registro da tarefa 002 atualizado.
