# 027 · Endurecimento para piloto

**Status:** em andamento · **Branch:** `027-endurecimento-piloto`

Tarefas desta rodada (uma por commit, sem iniciar a Fase 5 de IA):

- [x] 1. Confirmar estado atual (`tsc --noEmit`, lint, build) — commit `6493c99`.
- [x] 2. Git e `.gitignore` (`.env` e `.data` fora) — commit `63697e3`.
- [x] 3. Separar bancos de desenvolvimento/teste e piloto; conta demo proibida no piloto.
- [x] 4. Uploads em bucket privado com download autorizado por organização.
- [x] 5. Rate limit compartilhado entre instâncias.
- [x] 6. CI, Prettier e Sentry sem dados pessoais.
- [x] 7. Documentar backup, recuperação e retenção (LGPD) e testar restauração.

## Item 3 — Ambientes e bancos

- `.env` local passa a apontar apenas para o PostgreSQL local (`jusscale`); credenciais do Supabase ficam em `.env.pilot` (ignorado pelo git), com template versionado em `.env.pilot.example`.
- `npm run db:target` mostra o alvo efetivo (`DATABASE_URL`, `DIRECT_URL`, `E2E_DATABASE_URL`) e o arquivo de piloto sem expor credenciais.
- Guarda `lib/database-target.ts`: testes (Vitest `globalSetup`) e `prisma/seed.ts` recusam qualquer banco que não seja local. O seed não cria dados nem conta demo.
- `npm run db:check-pilot` (somente leitura) falha se encontrar usuário/organização demo ou resíduos E2E no banco de piloto.

## Item 4 — Storage privado e download por organização

- O adapter S3 já existente (`lib/storage/s3.ts`, SigV4 nativo, URLs pré-assinadas de 300s para upload e <= 60s para download) foi mantido; o boot de produção agora falha sem as cinco variáveis `STORAGE_S3_*` (build e E2E local continuam isentos), garantindo que nenhum ambiente de produção suba sem bucket privado.
- Documentado em `docs/STORAGE-PRIVADO.md` o provisionamento do bucket privado (sem leitura pública, CORS de PUT), o fluxo de upload/finalização e o download autenticado por organização via `withSession()` + `tenantDb()` + auditoria `file.downloaded` sem PII.
- Testes: `tests/unit/env.test.ts` cobre a exigência de storage em produção; `storage-adapters`, `download-route`, `responses-service` e `integration/public-submissions` cobrem assinatura, TTL, autorização e isolamento; `e2e/organization-isolation.spec.ts` cobre download cross-tenant 404/403.

## Item 5 — Rate limit compartilhado entre instâncias

- O rate limit já era persistido no PostgreSQL (`rate_limit_counters`), com `upsert` atômico por `(scope, key_hash, window_start)`, janela fixa de 60s, HMAC-SHA256 do IP com sal rotativo diário e contadores globais compartilhados por todas as instâncias. Nenhum IP/token/resposta vai para a tabela, logs ou Sentry.
- Adicionado caso de integração em `tests/integration/rate-limit.test.ts` que usa um `PrismaClient` independente para simular outra instância: o incremento feito por ela bloqueia a chamada seguinte do serviço, comprovando que o contador vive no Postgres e não em memória.
- Documentado em `docs/RATE-LIMIT.md`: escopos/limites, chave HMAC, expurgo oportunista/explícito, comportamento fail-closed, requisitos de migration/segredo por instância e testes. `.env.example` aponta para o documento.

## Item 6 — CI, Prettier e Sentry sem PII

- CI (`.github/workflows/ci.yml`) já rodava `db:deploy`, `format:check`, `lint`, `typecheck`, `test` e `build` contra PostgreSQL local; endurecido com `permissions: contents: read`, `workflow_dispatch`, concorrência por ref e timeout de 20 min. O fluxo completo foi executado localmente como validação.
- Prettier (`.prettierrc.json`/`.prettierignore`) ganhou `.data` no ignore para nunca varrer backups locais; `format:check` permanece no CI e na validação.
- Sentry: removidas leituras diretas de `process.env` em `instrumentation.ts`, `sentry.server.config.ts` e `sentry.edge.config.ts`, passando por `lib/env.ts` (`NEXT_RUNTIME`/`SENTRY_RELEASE` opcionais). Testes de `sanitizeEvent`/`beforeBreadcrumb` ampliados para confirmar redação de `x-forwarded-for`, `x-real-ip`, `x-vercel-forwarded-for`, `referer` e `user-agent`, além de dados de requisição em breadcrumbs. Documentação em `docs/QUALIDADE-E-SENTRY.md`.

## Item 7 — Backup, recuperação, retenção LGPD e ensaio de restauração

- Documentação operacional: `docs/BACKUP-E-RECUPERACAO.md` (ativos, política de backup DB+storage, metas de RPO/RTO, procedimento de recuperação e ensaio local), `docs/RETENCAO-LGPD.md` (matriz de retenção proposta, implementado × pendências, pedido de titular e incidente) e `.notes/lgpd-operacao.md` (acompanhamento).
- Script `scripts/db-restore-drill.mjs` + `npm run db:restore-drill`: recusa banco não local antes de qualquer conexão, faz `pg_dump --format=custom` via container Docker local, cria banco novo de verificação sem apagar nada, restaura com `pg_restore --exit-on-error` e compara tabelas, linhas, migrations e definições de triggers; grava relatório em `.data/backups/`.
- Ensaio executado em 28/12/2026 contra `localhost:5432/jusscale`: backup de 685.504 bytes (SHA-256 `d0e755c3cbc03a90cccf3dbabd218517a3d0c6ef28a3af2703ab60c1aa218e00`), banco `jusscale_restore_verify_20261228t162513z` preservado, 16 tabelas, 17.317 linhas, 11 migrations concluídas e 4 triggers iguais à origem — **restauração verificada**. Execução com `DATABASE_URL` remota foi recusada sem conectar.
- Pendências para dados reais: habilitar/confirmar backups automáticos/PITR do Supabase, agendar expurgos/retensão (020), validação jurídica da política (1.4) e ensaio de restauração no ambiente de piloto antes de dados reais.

## Follow-up do piloto (28/12/2026)

- **PR/CI:** branch `027-endurecimento-piloto` enviada ao remoto; PR #12 aberto sem merge (`https://github.com/MizaelSemM/JusScaleAI/pull/12`); CI `test` e Vercel passaram.
- **Inventário somente leitura do Supabase legado:** transações `READ ONLY`, sem PII. 1 usuário/1 organização potencialmente reais (sem marcadores de teste, e-mail não verificado, 1 vínculo/1 conta/4 sessões); nenhum cliente/atendimento/formulário/link/resposta claramente real. Parecem teste/resíduo: 257 clientes (252 “Cliente …” em 33 organizações órfãs + 5 “Teste …” na organização existente), 256 atendimentos, 337 formulários, 277 versões, 110 links, 2 respostas com marcador de teste, 0 arquivos e 2.149 logs de auditoria derivados desse conjunto; 7 contadores de rate limit (1 vigente) e 11 migrations. Nada foi apagado/alterado.
- **Ambiente de piloto:** criado `docs/PILOTO-SUPABASE.md` (checklist do painel Supabase: projeto novo `sa-east-1`, connection strings pooler/diretas, bucket privado, chaves S3, CORS, Resend, Sentry/Vercel) e `scripts/pilot-preflight.mjs` (`npm run db:pilot-preflight`), que valida `.env.pilot` sem imprimir segredos, recusa host local/placeholder/referências divergentes e exige schema `public` vazio + bucket privado em transação somente leitura. `.env.pilot.example` atualizado para o endpoint S3 direto do Supabase. Aguardando o projeto novo ser criado no painel e `.env.pilot` ser preenchido localmente para os itens 4–5.
