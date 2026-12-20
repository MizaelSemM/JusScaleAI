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

## 19/12/2026 — Tarefa 001, parte C (CI, Sentry e documentação .notes/)

### Decisões da parte C

- **CI (`.github/workflows/ci.yml`)**: `actions/checkout@v4`, `actions/setup-node@v4` (Node 24, cache npm), serviço `postgres:17-alpine` (usuário/banco/senha `jusscale`) com health check `pg_isready -U jusscale -d jusscale`, env `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET` (37 caracteres), `BETTER_AUTH_URL=http://localhost:3000`, `EMAIL_FROM`, `RESEND_API_KEY=""`. Passos: `npm ci`, `db:deploy`, `format:check`, `lint`, `typecheck`, `test`, `build`. Dispara em push/PR para `main` e `001-fundacao-setup`.
- **Template de PR (`.github/pull_request_template.md`)**: resumo, tarefa, checklist de comandos, isolamento/autorização verificados, sem dados pessoais em logs, notas atualizadas.
- **Dependabot (`.github/dependabot.yml`)**: ecossistemas `npm` e `github-actions`, atualizações semanais, limite de 10 PRs cada.
- **Sentry (`@sentry/nextjs@^11.28.0`)**: `instrumentation.ts` (inicia Sentry server/edge via `NEXT_RUNTIME`, preserva import de `lib/env`, expõe `onRequestError` com `captureRequestError`), `instrumentation-client.ts` (`onRouterTransitionStart`), `sentry.server.config.ts`, `sentry.edge.config.ts`, `next.config.ts` envolvido por `withSentryConfig` (sem upload de sourcemaps sem token; build passa sem segredos). `sendDefaultPii` substituído por `dataCollection` com tudo desligado (equivalente SDK v11): `userInfo: false`, `cookies: false`, `httpHeaders`, `urlQueryParams`, `httpBodies: []`, `stackFrameVariables: false`, `databaseQueryData: false`. Sem tracing (`tracesSampleRate: 0`) e sem session replay. `beforeSend`/`beforeBreadcrumb` removem `user`, `request.data`, cookies, headers sensíveis, query strings e limitam breadcrumbs (RNF-09: sem dados pessoais nem conteúdo de documentos). Sem `SENTRY_DSN` o Sentry fica desligado e o build passa.
- **Variáveis de ambiente**: `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` adicionadas como opcionais em `lib/env.ts`; `NEXT_PUBLIC_SENTRY_DSN` exposto ao cliente via `lib/env-public.ts` (encapsula leitura de `process.env`, respeitando a regra de não usá-lo fora de `lib/`). Todas documentadas em `.env.example` (vazias por padrão). Exceção documentada: `NEXT_PUBLIC_*` é lida por módulo público separado porque client instrumentation não pode ler `lib/env.ts` (contém segredos de servidor).
- **Testes**: `tests/unit/sentry-sanitize.test.ts` (8 testes de sanitização PII). Total: 10 arquivos / 53 testes.

### Decisões de produto da seção 17 do PRD (D-01 a D-13) — status pendente

- D-01 Público inicial: pendente.
- D-02 Provedor de IA: pendente.
- D-03 Estratégia de lançamento: pendente.
- D-04 Coleta: uma ou várias respostas por link?: pendente.
- D-05 Cliente pode salvar e retomar o preenchimento?: pendente.
- D-06 Tipos e tamanhos de arquivo permitidos: pendente.
- D-07 Modelos de documento prioritários e revisão jurídica dos modelos iniciais: pendente.
- D-08 Formatos de exportação indispensáveis: pendente.
- D-09 Modelo de cobrança e limites de uso de IA: pendente.
- D-10 RLS no Postgres além do `tenantDb()`: pendente.
- D-11 Mecanismo de processamento assíncrono (fila/worker): pendente.
- D-12 Papéis iniciais (`OWNER`/`ADMIN`/`MEMBER`) e convites: pendente.
- D-13 Armazenamento do token: só hash ou hash + prefixo exibível: pendente.

## 20/12/2026 — Correção da fundação multi-tenant (P-02/P-08, P-05 e P-12)

- **Multi-organização (P-02/P-08)**: `getAuthContext()` passa a buscar todas as Memberships do usuário (`findMany`), expondo `organizations`; `AuthContext.organization` e `role` são preenchidos automaticamente apenas quando existe uma única Membership e ficam `null` em multi-org (sem fallback para a última organização). `resolveActiveOrganization(context, organizationId?)` valida no servidor via `prismaBase.membership.findFirst({ where: { userId, organizationId } })`; em single-org um `organizationId` explícito diferente do próprio é rejeitado com `ForbiddenError`; em multi-org a ausência de seleção lança `MissingOrganizationSelectionError` e organização inválida/estrangeira lança `ForbiddenError`. `withSession()`/`withAdmin()` resolvem a organização antes de abrir `runWithTenant`, entregam ao handler o contexto ativo e `withAdmin()` valida `OWNER`/`ADMIN` no papel da Membership resolvida (corrige o caso multi-org em que `context.role` é `null`). `requireRole()` permanece para contexto de organização única resolvida automaticamente.
- **Dashboard multi-org**: `/dashboard` lê `searchParams.org` (Promise no Next.js 16) e chama `resolveActiveOrganization()` no servidor; sem seleção ou com organização inválida exibe o seletor sem renderizar dados de outra organização. `selectOrganizationAction` valida o campo com `selectOrganizationSchema` (Zod em `lib/schemas/organization.ts`) e apenas redireciona para `/dashboard?org=...`; a validação de autorização acontece novamente no servidor ao carregar o painel e em `withSession()`/`withAdmin()`.
- **Sem migration**: o par `(userId, organizationId)` já é único em `Membership` (`@@unique([userId, organizationId])` na migration inicial); nenhuma alteração de schema foi necessária.
- **Nested writes (P-05)**: `lib/tenant-relations.ts` lê os metadados relacionais reais do client Prisma (`_runtimeDataModel`, com fallback para `_originalClient._runtimeDataModel`) e identifica fields `kind: "object"` (ou com `relationName`). `tenantDb()` executa `assertSafeTenantOperation()` antes de qualquer operação: bloqueia qualquer field de relação real em `data`, `create`/`update` e `where` (inclusive dentro de `AND`/`OR`/`NOT`), com `NestedTenantWriteError`, `OrganizationReassignmentError` (subclasse para a relação `organization`) e `UnsupportedTenantRelationFilterError`; valores de campos JSON e escalares não são percorridos, então objetos com chaves `create`/`update`/`connect` não são bloqueados por engano; se os metadados estiverem ausentes/inválidos, lança `TenantRelationMetadataError` e bloqueia a operação (fail-closed). `organizationId` escalar continua sobrescrito pela organização ativa.
- **Testes P-05**: `tests/unit/tenant-relations.test.ts` cobre detecção de relations, JSON/escalares com nomes de operações, todos os tipos de nested write, `organization`, upsert, arrays e filtros relacionais; `tests/integration/tenant-nested.test.ts` exercita os metadados reais do Prisma e o Postgres com `Membership`/`User`/`Organization`, cobrindo connect, connectOrCreate, create/update/delete aninhados, updateMany, upsert, filtro relacional e operações escalares normais. Como o model `Client` atual não tem campo JSON, os testes de campos JSON usam metadados sintéticos (sem migration).
- **Restrição a `prismaBase` (P-12)**: `eslint.config.mjs` adiciona `no-restricted-imports` bloqueando `@/lib/prisma` e caminhos relativos para `lib/prisma` em todo o código, com allowlist mínima: `lib/prisma.ts`, `lib/auth.ts`, `lib/tenant-prisma.ts`, `lib/session.ts`, `server/services/signup.ts`, `prisma/seed.ts`, `prisma.config.ts` e `tests/**`. `tests/unit/eslint-prisma-boundary.test.ts` executa o ESLint real e comprova bloqueio em novo serviço, Server Action, componente e import relativo, e permissão no allowlist.
- **Verificações**: `format:check`, `lint`, `typecheck`, `test` (14 arquivos / 84 testes) e `build` passando em 20/12/2026.
