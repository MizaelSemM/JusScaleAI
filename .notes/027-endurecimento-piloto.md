# 027 · Endurecimento para piloto

**Status:** em andamento · **Branch:** `027-endurecimento-piloto`

Tarefas desta rodada (uma por commit, sem iniciar a Fase 5 de IA):

- [x] 1. Confirmar estado atual (`tsc --noEmit`, lint, build) — commit `6493c99`.
- [x] 2. Git e `.gitignore` (`.env` e `.data` fora) — commit `63697e3`.
- [x] 3. Separar bancos de desenvolvimento/teste e piloto; conta demo proibida no piloto.
- [x] 4. Uploads em bucket privado com download autorizado por organização.
- [ ] 5. Rate limit compartilhado entre instâncias.
- [ ] 6. CI, Prettier e Sentry sem dados pessoais.
- [ ] 7. Documentar backup, recuperação e retenção (LGPD) e testar restauração.

## Item 3 — Ambientes e bancos

- `.env` local passa a apontar apenas para o PostgreSQL local (`jusscale`); credenciais do Supabase ficam em `.env.pilot` (ignorado pelo git), com template versionado em `.env.pilot.example`.
- `npm run db:target` mostra o alvo efetivo (`DATABASE_URL`, `DIRECT_URL`, `E2E_DATABASE_URL`) e o arquivo de piloto sem expor credenciais.
- Guarda `lib/database-target.ts`: testes (Vitest `globalSetup`) e `prisma/seed.ts` recusam qualquer banco que não seja local. O seed não cria dados nem conta demo.
- `npm run db:check-pilot` (somente leitura) falha se encontrar usuário/organização demo ou resíduos E2E no banco de piloto.

## Item 4 — Storage privado e download por organização

- O adapter S3 já existente (`lib/storage/s3.ts`, SigV4 nativo, URLs pré-assinadas de 300s para upload e <= 60s para download) foi mantido; o boot de produção agora falha sem as cinco variáveis `STORAGE_S3_*` (build e E2E local continuam isentos), garantindo que nenhum ambiente de produção suba sem bucket privado.
- Documentado em `docs/STORAGE-PRIVADO.md` o provisionamento do bucket privado (sem leitura pública, CORS de PUT), o fluxo de upload/finalização e o download autenticado por organização via `withSession()` + `tenantDb()` + auditoria `file.downloaded` sem PII.
- Testes: `tests/unit/env.test.ts` cobre a exigência de storage em produção; `storage-adapters`, `download-route`, `responses-service` e `integration/public-submissions` cobrem assinatura, TTL, autorização e isolamento; `e2e/organization-isolation.spec.ts` cobre download cross-tenant 404/403.
