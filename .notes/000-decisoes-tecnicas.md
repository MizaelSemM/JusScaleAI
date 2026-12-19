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
