# 002 · Auth e multi-tenant

**Status:** ✅ Concluída em 19/12/2026 (Partes A e B; pendências da Fase 1 registradas abaixo)
**Requisitos:** RF-01…05, RNF-03/04 (seção 7.1 e 8)
**Prioridade:** P0 · **Depende de:** 001 · **Bloqueia:** 003, 004, 006, 007

## O que fazer

### Parte A — Autenticação, sessão e painel

- [x] Configurar Better Auth 1.7 com Prisma Adapter (`lib/auth.ts`), route handler em `app/api/auth/[...all]/route.ts` e models `Session`, `Account` e `Verification` com migration aplicada
- [x] Implementar cadastro transacional em `server/services/signup.ts` criando `User`, `Account` credential com senha em hash, `Organization` e `Membership` `OWNER`
- [x] Criar schemas Zod em `lib/schemas/auth.ts` (login, cadastro, esqueci a senha e redefinição com confirmação) e validar entradas no servidor
- [x] Criar telas em pt-BR com React Hook Form + Zod e shadcn/ui: `/login`, `/cadastro`, `/esqueci-senha` e `/redefinir-senha`
- [x] Implementar logout e painel vazio em `/dashboard` com botão sair
- [x] Implementar redefinição de senha via Resend (`lib/email.ts`), com fallback de link no console em desenvolvimento
- [x] Criar `proxy.ts` verificando apenas o cookie de sessão e redirecionando rotas privadas para `/login`
- [x] Criar `lib/session.ts` com `requireAuth()` e `requireRole()` validando sessão, vínculo e papel no servidor
- [x] Adicionar `EMAIL_FROM` em `lib/env.ts`/`.env.example` e permitir build de produção sem `RESEND_API_KEY` (validação de runtime mantida)

### Parte B — Multi-tenant e isolamento

- [x] Implementar `lib/tenant-context.ts` com `AsyncLocalStorage` (`organizationId`, `userId` e `role`) e erro explícito quando chamado fora de contexto
- [x] Implementar `tenantDb()` em `lib/tenant-prisma.ts` com extensão `$extends` que injeta `organization_id` em create/update e filtra `organization_id` em find/update/delete/count/aggregate/groupBy/upsert
- [x] Implementar `withSession()` e `withAdmin()` em `lib/access.ts`, resolvendo sessão, vínculo, organização e papel no servidor e abrindo o contexto de tenant
- [x] Bloquear `$queryRaw`/`$executeRaw` (e variantes unsafe/typed) no ESLint fora de `lib/`
- [x] Adicionar model Prisma mínimo `Client` (`id`, `organization_id`, `name`) com migration aplicada e client regenerado
- [x] Criar testes de integração de isolamento entre organizações contra Postgres real e teste de `tenantDb()` sem contexto
- [x] Criar teste estrutural do schema Prisma exigindo `organization_id` em models fora das exceções

**Pendências da Fase 1 (reconciliadas na parte C de 001-fundacao-setup):** CI (GitHub Actions) concluído em `.github/workflows/ci.yml`; Sentry concluído sem PII (`lib/sentry.ts`, `instrumentation.ts`, `instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `withSentryConfig` em `next.config.ts`); deploy de preview na Vercel segue em aberto (não implementado nesta tarefa).

## Testes automatizados

- [x] Schemas de autenticação (`tests/unit/auth-schemas.test.ts`)
- [x] Cadastro transacional, hash de senha e e-mail duplicado (`tests/unit/signup.test.ts`)
- [x] Sessão, redirecionamento e RBAC (`tests/unit/session.test.ts`)
- [x] Proxy de cookie de sessão (`tests/unit/proxy.test.ts`)
- [x] Validação de ambiente incluindo fase de build (`tests/unit/env.test.ts`)
- [x] Contexto de tenant, `withSession`/`withAdmin` e RBAC (`tests/unit/access.test.ts`)
- [x] Teste estrutural multi-tenant do schema Prisma (`tests/unit/schema-tenant.test.ts`)
- [x] Isolamento entre organizações contra Postgres real (`tests/integration/tenant-isolation.test.ts`)

**✅ Critério de aceite (Parte A):** `format:check`, `lint`, `typecheck`, `test` e `build` passam; fluxo cadastro → painel → logout → login → reset validado contra o Postgres local.

**✅ Critério de aceite (Parte B):** `format:check`, `lint`, `typecheck`, `test` e `build` passam; teste de isolamento contra Postgres real prova que um usuário não lê, edita nem apaga dados de outra organização; `tenantDb()` falha fora de contexto; teste estrutural quebra a suíte se um model novo (fora das exceções) não tiver `organization_id`.

---

## 📝 Registro (19/12/2026 — Parte A concluída)

- Better Auth 1.7.31 configurado com `prismaAdapter(prismaBase, { provider: "postgresql" })`, `nextCookies()` como último plugin e `baseURL`/`secret` via `lib/env.ts`.
- Schema Prisma ganhou `Session` (`sessions`), `Account` (`accounts`) e `Verification` (`verifications`); migration `20261219124544_auth` criada e aplicada no Postgres local. `npx prisma generate` atualizou o client em `lib/generated/prisma`.
- `server/services/signup.ts` cria `User` + `Account` credential (senha com `hashPassword` de `better-auth/crypto`) + `Organization` + `Membership` `OWNER` na mesma transação; duplicidade gera `EmailAlreadyInUseError`.
- Server Actions em `app/(auth)/*/actions.ts` validam entrada com Zod e chamam `auth.api` com `headers()`; login automático após cadastro; logout em `app/(app)/dashboard/actions.ts`.
- Telas em `app/(auth)/` (`login`, `cadastro`, `esqueci-senha`, `redefinir-senha`) com formulários client em React Hook Form + `zodResolver` + shadcn/ui. `/redefinir-senha` usa `<Suspense>` por causa de `searchParams` com Cache Components.
- `lib/email.ts` usa Resend quando `RESEND_API_KEY` está configurada e imprime o link no console em desenvolvimento. `lib/env.ts` aceita `NEXT_PHASE=phase-production-build` sem a chave para viabilizar `next build`, mantendo falha rápida em runtime de produção.
- `proxy.ts` usa `getSessionCookie` (sem validação de sessão no proxy). `lib/session.ts` valida a sessão real com `auth.api.getSession`, busca a Membership no banco e implementa `requireAuth`/`requireRole` com `ForbiddenError`.
- `/dashboard` exibe nome do escritório, saudação ao usuário, estado vazio e botão sair; rota protegida pelo proxy e por `requireAuth()` no servidor.
- Testes: 6 arquivos / 29 testes passando. Validação manual com Playwright contra `next dev` + Postgres local cobriu cadastro, painel, logout, duplicado, login, pedido de reset (link capturado no log), redefinição e login com nova senha.
- Decisões registradas em `.notes/000-decisoes-tecnicas.md`.

---

## 📝 Registro (19/12/2026 — Parte B concluída)

- `lib/tenant-context.ts` criado com `AsyncLocalStorage` guardando `organizationId`, `userId` e `role`, além de `runWithTenant()`, `getTenantContext()` e `requireTenantContext()` (lança `MissingTenantContextError` fora do contexto).
- `lib/tenant-prisma.ts` implementa `tenantDb()` com `Prisma.defineExtension`/`$allModels.$allOperations`: valida o contexto na chamada e na operação; filtra todos os finds/count/aggregate/groupBy/updates/deletes com `AND: [..., { organizationId }]` preservando os filtros do chamador; injeta/força `organizationId` em creates, updates e upsert; recusa models de sistema (`User`, `Organization`, `Session`, `Account`, `Verification`) com `UnsupportedTenantModelError`.
- `lib/access.ts` criado com `withSession()` (via `requireAuth()`) e `withAdmin()` (via `requireRole("OWNER", "ADMIN")`), abrindo o contexto de tenant a partir da sessão validada no servidor.
- Model `Client` mínimo adicionado ao `prisma/schema.prisma` com `organizationId @map("organization_id")`, índice e `@@map("clients")`; migration `20261219130115_client` aplicada e client Prisma regenerado em `lib/generated/prisma`.
- ESLint atualizado com `no-restricted-properties` para `$queryRaw`, `$queryRawUnsafe`, `$queryRawTyped`, `$executeRaw` e `$executeRawUnsafe` fora de `lib/`; regra validada manualmente (erro fora de `lib/`, permitido dentro).
- `vitest.config.mts` carrega `.env` com `dotenv/config` para os testes de integração. `tests/integration/tenant-isolation.test.ts` cobre: falha sem contexto, leitura (findMany/findUnique/findUniqueOrThrow/findFirst/count), edição (update/updateMany, inclusive tentando trocar `organizationId`), exclusão (delete/deleteMany), injeção em create/createMany, upsert, transação, recusa de models de sistema e contextos concorrentes; dados de teste criados com sufixo único e removidos no `afterAll`. `tests/unit/access.test.ts` cobre abertura de contexto e RBAC; `tests/unit/schema-tenant.test.ts` parseia o schema e falha para model fora das exceções sem `organizationId @map("organization_id")`.
- Verificações finais: `format:check`, `lint`, `typecheck`, `test` (9 arquivos / 45 testes) e `build` passando. Decisões registradas em `.notes/000-decisoes-tecnicas.md`.

---

## 🔄 Atualização (19/12/2026) — Reconciliação de pendências da Fase 1 com a parte C de 001-fundacao-setup

- CI (GitHub Actions) concluído: `.github/workflows/ci.yml` com Node 24, `postgres:17-alpine`, health check `pg_isready`, `npm ci`, `db:deploy`, `format:check`, `lint`, `typecheck`, `test` e `build`. YAML validado. Dispara em push/PR para `main` e `001-fundacao-setup`.
- Sentry concluído sem PII: `@sentry/nextjs@^11.28.0`, `instrumentation.ts`/`instrumentation-client.ts`/`sentry.server.config.ts`/`sentry.edge.config.ts`, `withSentryConfig` em `next.config.ts`, `dataCollection` tudo desligado (equivalente `sendDefaultPii: false` no SDK v11), `tracesSampleRate: 0`, sem session replay, `beforeSend`/`beforeBreadcrumb` removem `user`, `request.data`, cookies, headers sensíveis, query strings. Sem `SENTRY_DSN` o Sentry fica desligado e o build passa.
- Deploy de preview na Vercel segue em aberto (não implementado nesta tarefa).

---

## 🔄 Atualização (20/12/2026) — Correção P-02/P-08, P-05 e P-12

- Multi-organização implementada em `lib/session.ts`, `lib/access.ts` e `/dashboard`: `getAuthContext()` lista todas as Memberships; seleção automática apenas com uma organização; multi-org exige organização explícita validada no servidor via Membership (`userId` + `organizationId`); `withSession()`/`withAdmin()` abrem o tenant com a Membership resolvida e `withAdmin()` valida o papel nela; organização inválida/seleção ausente resultam em erro explícito, nunca fallback. Dashboard lê `searchParams.org` no servidor, rejeita organização inválida e exibe seletor sem renderizar contexto errado; `selectOrganizationAction` valida entrada com Zod (`lib/schemas/organization.ts`) e apenas redireciona para a dica de rota `/dashboard?org=...`.
- Nested writes bloqueados por metadados reais do Prisma em `lib/tenant-relations.ts`/`lib/tenant-prisma.ts`: relations reais em `data`/`create`/`update`/`where` (incluindo `AND`/`OR`/`NOT`) lançam `NestedTenantWriteError`, `OrganizationReassignmentError` ou `UnsupportedTenantRelationFilterError`; campos JSON/escalares não são percorridos; metadados ausentes/inválidos lançam `TenantRelationMetadataError` (fail-closed).
- P-12: `no-restricted-imports` em `eslint.config.mjs` bloqueia `@/lib/prisma` (e caminhos relativos para `lib/prisma`) fora da allowlist mínima de sistema/infraestrutura/testes; `tests/unit/eslint-prisma-boundary.test.ts` valida bloqueio e allowlist usando a API real do ESLint.
- Testes: `tests/unit/session.test.ts` e `tests/unit/access.test.ts` atualizados para multi-org/RBAC; novos `tests/unit/tenant-relations.test.ts`, `tests/unit/eslint-prisma-boundary.test.ts`, `tests/unit/organization-schema.test.ts` e `tests/integration/tenant-nested.test.ts`; `tests/integration/tenant-isolation.test.ts` mantido verde. Total: 14 arquivos / 84 testes.
- Sem migration nova; decisões e detalhes em `.notes/000-decisoes-tecnicas.md` (seção 20/12/2026).
