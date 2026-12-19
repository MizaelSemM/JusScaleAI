# 002 · Auth e multi-tenant

**Status:** ⏳ Em andamento (Parte A concluída em 19/12/2026)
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

### Parte B — Pendente

- [ ] Implementar `tenantDb()`/`tenant-prisma` com escopo por `organization_id` e testes de isolamento entre organizações
- [ ] Demais itens da Fase 1 ainda não iniciados (ex.: CI, Sentry e preview na Vercel)

## Testes automatizados

- [x] Schemas de autenticação (`tests/unit/auth-schemas.test.ts`)
- [x] Cadastro transacional, hash de senha e e-mail duplicado (`tests/unit/signup.test.ts`)
- [x] Sessão, redirecionamento e RBAC (`tests/unit/session.test.ts`)
- [x] Proxy de cookie de sessão (`tests/unit/proxy.test.ts`)
- [x] Validação de ambiente incluindo fase de build (`tests/unit/env.test.ts`)

**✅ Critério de aceite (Parte A):** `format:check`, `lint`, `typecheck`, `test` e `build` passam; fluxo cadastro → painel → logout → login → reset validado contra o Postgres local.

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
