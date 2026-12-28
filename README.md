# JusScale AI

Plataforma SaaS de gestão e automação jurídica com IA para advogados autônomos e pequenos escritórios. O `PRD.md` é a fonte de verdade do planejamento.

## Stack

- **App:** Next.js 16 (App Router), React 19, TypeScript
- **UI:** Tailwind CSS 4, shadcn/ui, lucide-react
- **Banco:** PostgreSQL (Supabase) + Prisma 7 + `@prisma/adapter-pg`/`pg`
- **Validação:** Zod 4
- **Auth:** Better Auth
- **Testes:** Vitest (unitários e integração) + Playwright (e2e)
- **Qualidade:** ESLint + Prettier

## Estrutura

```text
app/            rotas e telas; grupos (auth)/, (app)/, (marketing)/ e coleta/[token]/ pública
components/     UI compartilhada — ui/ (shadcn), brand, nav, layout
lib/            infra e utilitários puros — env.ts (Zod), prisma.ts, schemas/, storage/, ai/
server/         regras de negócio — services/ por domínio
prisma/         schema, migrations e seed
tests/          testes unitários (unit/) e de integração (integration/)
e2e/            testes Playwright
.notes/         planejamento, decisões, tarefas e backlog
.github/        workflows de CI
docker-compose.yml  Postgres local para desenvolvimento e testes
AGENTS.md       regras para agentes e contribuidores
PRD.md          fonte de verdade do produto
```

## Ambiente e banco

Desenvolvimento/testes e piloto usam bancos separados:

| Ambiente        | Banco                                           | Configuração                        |
| --------------- | ----------------------------------------------- | ----------------------------------- |
| Desenvolvimento | Postgres local (`jusscale`)                     | `.env` (ignorado)                   |
| Testes/E2E      | Postgres local (`jusscale_e2e` para Playwright) | `.env` / `E2E_DATABASE_URL`         |
| Piloto/produção | Postgres gerenciado (Supabase) e bucket privado | `.env.pilot` (ignorado) ou provedor |

1. Copie `.env.example` para `.env` (valores locais) e, para operações de piloto, `.env.pilot.example` para `.env.pilot` (ignorado).
2. Suba o Postgres local: `docker compose up -d`.
3. Aplique as migrations: `npm run db:deploy` (ou `npm run db:migrate` ao criar uma nova migration).
4. Antes de rodar `npm test`, `npm run e2e` ou `npm run db:seed`, confira o alvo com `npm run db:target`; testes e seed recusam banco não local.
5. O banco de piloto não pode conter conta demo nem resíduos E2E: valide com `npm run db:check-pilot`.

As variáveis de ambiente são validadas por Zod em `lib/env.ts`; a validação falha rapidamente no boot do servidor.

## Documentação operacional

- [`docs/STORAGE-PRIVADO.md`](docs/STORAGE-PRIVADO.md): bucket privado, upload pré-assinado e download por organização.
- [`docs/RATE-LIMIT.md`](docs/RATE-LIMIT.md): rate limit compartilhado entre instâncias via PostgreSQL.
- [`docs/QUALIDADE-E-SENTRY.md`](docs/QUALIDADE-E-SENTRY.md): CI, Prettier e Sentry sem dados pessoais.
- [`docs/PILOTO-SUPABASE.md`](docs/PILOTO-SUPABASE.md): checklist de provisionamento do piloto em projeto Supabase novo e vazio.
- [`docs/BACKUP-E-RECUPERACAO.md`](docs/BACKUP-E-RECUPERACAO.md): backup, recuperação e ensaio de restauração.
- [`docs/RETENCAO-LGPD.md`](docs/RETENCAO-LGPD.md): retenção, exclusão, pedidos de titular e incidentes.

## Scripts

| Script                       | Descrição                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run dev`                | Inicia o servidor de desenvolvimento                                                         |
| `npm run build`              | Gera a build de produção                                                                     |
| `npm run start`              | Inicia o servidor de produção                                                                |
| `npm run lint`               | Executa o ESLint                                                                             |
| `npm run typecheck`          | Gera tipos do Next (`next typegen`) e checa TypeScript                                       |
| `npm run format`             | Formata os arquivos com Prettier                                                             |
| `npm run format:check`       | Verifica a formatação com Prettier                                                           |
| `npm run test`               | Executa os testes unitários com Vitest                                                       |
| `npm run test:watch`         | Executa o Vitest em modo watch                                                               |
| `npm run test:coverage`      | Executa os testes com relatório de cobertura                                                 |
| `npm run e2e`                | Executa os testes end-to-end com Playwright                                                  |
| `npm run db:migrate`         | Cria migration (`migrate dev --create-only`) e aplica (`deploy`)                             |
| `npm run db:deploy`          | Aplica as migrations pendentes                                                               |
| `npm run db:seed`            | Executa o seed (`prisma/seed.ts`, apenas banco local, sem demo)                              |
| `npm run db:studio`          | Abre o Prisma Studio                                                                         |
| `npm run db:target`          | Mostra os bancos efetivo e de piloto sem expor credenciais                                   |
| `npm run db:check-pilot`     | Verifica conta demo e resíduos E2E no banco de piloto                                        |
| `npm run db:restore-drill`   | Ensaio local de backup/restauração com verificação de tabelas, linhas, migrations e triggers |
| `npm run db:pilot-preflight` | Valida `.env.pilot` e exige projeto Supabase novo/vazio/bucket privado (somente leitura)     |
