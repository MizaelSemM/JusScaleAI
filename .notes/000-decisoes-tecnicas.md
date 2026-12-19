# Decisões técnicas — JusScale AI

Log append-only de decisões técnicas. Nunca apagar linhas; revisões são registradas como "revisto em DD/MM/AAAA".

## 19/12/2026 — Tarefa 001, parte A (scaffold)

- **Next.js 16.5.3** via `create-next-app` (App Router, TypeScript, Tailwind CSS 4, ESLint), na raiz e sem pasta `src`, conforme seção 11.2 do PRD.
- **Prettier** com `eslint-config-prettier` no ESLint. `PRD.md` fica no `.prettierignore` para preservar a fonte de verdade sem reformatação.
- **`@types/node` atualizado para `^24`**: o Vitest 5 exige `@types/node` `^22.0.0 || >=24.0.0`.
- **Vitest 5** com cobertura V8 e alias `@` apontando para a raiz. Teste de exemplo em `tests/unit/utils.test.ts`.
- **Playwright 1.66** com Chromium e `webServer` apontando para `npm run dev`; `reuseExistingServer: true` evita ler `process.env` na configuração. Teste de exemplo em `e2e/home.spec.ts`.
- **shadcn/ui** inicializado com preset `radix-nova` (Radix + estilo Nova); componentes adicionados: `button`, `input`, `label` e `card`.
- **Pastas vazias da seção 11.2** criadas com `.gitkeep`; `.notes/` recebe os arquivos de planejamento.
- Decisões de produto da seção 17 do PRD (D-01 a D-13) permanecem pendentes.

## 19/12/2026 — Tarefa 001, parte B (env, Prisma e Postgres local)

- **Zod 4 em `lib/env.ts`**: valida `DATABASE_URL` e `DIRECT_URL` como URLs PostgreSQL, `BETTER_AUTH_SECRET` com mínimo de 32 caracteres, `BETTER_AUTH_URL` http(s) e `RESEND_API_KEY` opcional em desenvolvimento/testes e obrigatória em produção. `instrumentation.ts` importa `lib/env.ts` para falhar rápido no boot do Next.
- **Prisma 7.10.1** com `prisma.config.ts` (lê `DIRECT_URL` de `lib/env.ts` para migrations; runtime usa `DATABASE_URL` via `@prisma/adapter-pg`/`pg` em `lib/prisma.ts`, exportando `prismaBase`).
- **Generator `prisma-client`** com saída em `lib/generated/prisma` commitada no repositório, para que `typecheck`/`build` funcionem sem exigir `prisma generate` ou variáveis de ambiente no install. Arquivos gerados ficam fora de ESLint/Prettier.
- **Schema**: `User` (`users`), `Organization` (`organizations`), `Membership` (`memberships`) e enum `Role` (`membership_role`: `OWNER`, `ADMIN`, `MEMBER`), com nomes de tabelas/colunas em snake_case via `@@map`/`@map`. Tabelas no plural para evitar conflito com palavra reservada `user` no Postgres.
- **Migrations determinísticas** via `db:migrate` (`prisma migrate dev --create-only && prisma migrate deploy`), conforme seção 11.3; `db:deploy`, `db:seed` (seed mínimo idempotente) e `db:studio` adicionados.
- **Postgres local**: `docker-compose.yml` com `postgres:17-alpine` na porta 5432 (base/usuário/senha `jusscale`) para desenvolvimento e testes.
- **`.env.example`** versionado (`.gitignore` liberado com `!.env.example`); `.env` local fica ignorado.

## 19/12/2026 — Tarefa 002, parte A (auth e multi-tenant)

- **Better Auth 1.7.31 + Prisma Adapter** (`lib/auth.ts`) usando `prismaBase` com provider `postgresql`; `emailAndPassword` habilitado (8–128 caracteres), `revokeSessionsOnPasswordReset: true` e plugin `nextCookies()` por último. Route Handler em `app/api/auth/[...all]/route.ts` via `toNextJsHandler`.
- **Schema Better Auth**: adicionados `Session` (`sessions`), `Account` (`accounts`) e `Verification` (`verifications`), com snake_case via `@map`/`@@map` e FKs em cascata; migration `20261219124544_auth` aplicada. Senha do credential account é hash scrypt de `better-auth/crypto`.
- **Cadastro transacional** (`server/services/signup.ts`): em um único `prismaBase.$transaction`, verifica e-mail único, cria `User`, `Account` (`providerId: "credential"`, `accountId = user.id`, `password` com hash), `Organization` e `Membership` com papel `OWNER`. E-mail normalizado em minúsculas; duplicidade vira `EmailAlreadyInUseError` (`server/errors.ts`), sem criar organização órfã. Não foi usado `signUpEmail` do Better Auth porque ele não permite criar Organization/Membership na mesma transação.
- **Server Actions com validação Zod no servidor**: login, cadastro, solicitar redefinição e redefinir senha usam os schemas de `lib/schemas/auth.ts` e `auth.api` com `headers()`; a sessão é criada via cookie HTTP-only propagado pelo plugin `nextCookies()`. Após o cadastro, a action faz login automático com `signInEmail`.
- **Redefinição de senha**: `requestPasswordReset` com `redirectTo: "/redefinir-senha"` (Better Auth resolve a URL relativa contra `baseURL`, redireciona com `?token=`); `lib/email.ts` envia via Resend quando `RESEND_API_KEY` existe e registra o link no console em desenvolvimento. Nova variável `EMAIL_FROM` (default `JusScale AI <onboarding@resend.dev>`). Página `/redefinir-senha` adicionada para fechar o RF-01.
- **`proxy.ts`** verifica apenas a presença do cookie de sessão com `getSessionCookie(request)` e redireciona para `/login` rotas privadas (`matcher: ["/dashboard/:path*"]`). A validação real da sessão e do vínculo é feita no servidor em `lib/session.ts` (`requireAuth()`/`requireRole()`), que busca a Membership do usuário no banco (via `prismaBase`) e lança `ForbiddenError` quando o papel não é autorizado.
- **`cacheComponents`/`partialPrefetching`**: páginas que dependem de `headers()` ou `searchParams` (`/dashboard` e `/redefinir-senha`) foram envolvidas em `<Suspense>` para compatibilidade com o build do Next.js 16.5.3.
- **Ambiente em build**: `lib/env.ts` aceita `NEXT_PHASE=phase-production-build` sem `RESEND_API_KEY` para permitir `next build` sem segredos de e-mail; em runtime de produção (`next start`), a ausência de `RESEND_API_KEY` continua falhando rápido. Teste adicionado em `tests/unit/env.test.ts`.
- **Testes**: `tests/unit/auth-schemas.test.ts`, `tests/unit/signup.test.ts` (transação, hash, duplicado e erro inesperado), `tests/unit/session.test.ts` (sessão real, redirecionamento, RBAC) e `tests/unit/proxy.test.ts` (cookie ausente/presente). Total: 6 arquivos / 29 testes.
- **Validação manual**: fluxo completo executado com Playwright contra `next dev` e Postgres local (cadastro → painel vazio → logout → cadastro duplicado → login → solicitação de reset com link no log → redefinição → login com senha nova); usuários/escritórios de teste removidos do banco local ao final.

## 19/12/2026 — Tarefa 002, parte B (tenantDb, contexto e isolamento)

- **Contexto de tenant** (`lib/tenant-context.ts`): `AsyncLocalStorage<TenantContext>` com `organizationId`, `userId` e `role`; `runWithTenant()` abre o contexto e `requireTenantContext()` lança `MissingTenantContextError` fora dele. O contexto só é aberto no servidor a partir da sessão validada.
- **`lib/access.ts`**: `withSession()` usa `requireAuth()` e `withAdmin()` usa `requireRole("OWNER", "ADMIN")`; ambos abrem o contexto de tenant com os dados retornados pelo servidor e executam o handler dentro dele. Papel e organização nunca vêm do client.
- **`tenantDb()`** (`lib/tenant-prisma.ts`): extensão `Prisma.defineExtension` aplicada em `prismaBase.$extends` com hook `$allModels.$allOperations`. Valida o contexto na chamada e em cada operação; adiciona `AND: [..., { organizationId }]` ao `where` (preservando os filtros do chamador, inclusive tentativas de informar outra organização, que resultam em vazio/não encontrado); injeta `organizationId` em `data` de `create`/`createMany`/`createManyAndReturn` e em `create`/`update` do `upsert`, sobrescrevendo qualquer valor enviado pelo chamador; em `update`/`updateMany`/`updateManyAndReturn` também força `organizationId` para a organização atual. Operações não suportadas lançam erro.
- **Models de sistema**: `tenantDb()` recusa `User`, `Organization`, `Session`, `Account` e `Verification` com `UnsupportedTenantModelError`, orientando o uso de `prismaBase` em código de sistema. `Membership` tem `organizationId` e é filtrada normalmente pelo tenant.
- **Limitação conhecida**: writes aninhados (nested create/update de relations) não são reescopados automaticamente; ao adicionar relations em tasks futuras, serviços devem gravar models tenant-scoped diretamente via `tenantDb()` ou validar o escopo explicitamente.
- **Schema e migration**: adicionado model mínimo `Client` (`id`, `organizationId @map("organization_id")`, `name`, índice em `organization_id`, tabela `clients`) com migration determinística `20261219130115_client`, aplicada no Postgres local; será expandido na tarefa 003. Campo Prisma em camelCase mapeado para coluna snake_case, seguindo o padrão do schema.
- **ESLint**: `no-restricted-properties` bloqueia `$queryRaw`, `$queryRawUnsafe`, `$queryRawTyped`, `$executeRaw` e `$executeRawUnsafe` em todo o código fora de `lib/` (uso restrito em infraestrutura fica permitido).
- **Testes**: `tests/integration/tenant-isolation.test.ts` roda contra Postgres real (Vitest carrega `.env` via `import "dotenv/config"` em `vitest.config.mts`) e cobre leitura, edição, exclusão, `count`, `create`/`createMany`, `upsert`, transações, contextos concorrentes e falha sem contexto; `tests/unit/access.test.ts` cobre `withSession`/`withAdmin` e o contexto; `tests/unit/schema-tenant.test.ts` percorre `prisma/schema.prisma` e exige `organizationId @map("organization_id")` em todo model fora das exceções (`User`, `Organization`, `Membership`, `Session`, `Account`, `Verification`). Total: 9 arquivos / 45 testes.
