# 009 · Coleta — E2E e segurança

**Status:** 🔄 Em progresso (nesta rodada: 009.1–009.4; 009.5–009.9 pendentes)
**Requisitos:** Fase 4 · Coleta (PRD seções 5 e 7) — E2E, segurança e isolamento
**Prioridade:** P0 · **Depende de:** 008

## Escopo desta rodada

- [x] 009.1 — Base E2E com banco dedicado, cleanup seguro, revisão do WIP e pré-requisito de build
- [ ] 009.2 — E2E completo: cadastro → cliente → atendimento → formulário → link → upload → envio → CRM → download
- [ ] 009.3 — E2E de segurança pública: links inválidos/expirados/revogados/respondidos, validação de upload, rate limit 429 + headers, logs sem token/PII
- [ ] 009.4 — E2E/isolamento entre organizações, incluindo `fileId` alheio, links, respostas e FKs compostas
- [ ] 009.5–009.9 — pendentes (fora desta rodada): provedor de antivírus real, CORS/bucket S3, agendamento do expurgo, preview/validação em ambiente real e demais endurecimentos.

## 009.1 — Base E2E e banco dedicado

- **WIP revisado e aceito:** `playwright.config.ts`, `scripts/e2e-server.mjs`, `tests/helpers/e2e-global-teardown.ts`, `server/services/public-links.ts` e `tests/unit/public-links-service.test.ts`. Em `public-links.ts`, o link já respondido passou a chamar `rejectUnavailable(ip)`, recebendo a mesma resposta genérica, contagem `token_invalid` e atraso progressivo de token inválido; sem discordância (fecha diferença observável por timing/rate limit).
- **Banco dedicado:** `E2E_DATABASE_URL` (documentada em `.env.example` e validada em `lib/env.ts`) é obrigatória. `playwright.config.ts`, `scripts/e2e-server.mjs` e `tests/helpers/e2e-db.ts` recusam executar se a variável faltar, se `VERCEL_ENV=production` ou se apontar para o mesmo banco de `DATABASE_URL`/`DIRECT_URL` (comparação canônica host:porta/banco, ignorando credenciais/query/schema). O wrapper do servidor troca `DATABASE_URL`/`DIRECT_URL` apenas no processo filho do Next, após validar o isolamento.
- **Cleanup seguro:** `cleanupLeftoverE2eData()` só remove organizações com prefixo `[E2E] ` e usuários `@e2e.jusscale.test` (helpers `e2eMarkerName`/`e2eEmail`), em ordem compatível com FKs `RESTRICT`; preserva dados não marcados. `audit_logs`, `form_versions` e formulários publicados permanecem por imutabilidade/append-only (mesmo critério dos testes de integração; sem SQL cru para burlar triggers).
- **Build como pré-requisito:** `scripts/e2e-server.mjs` falha com instrução clara se `.next/BUILD_ID` não existir (`npm run build` antes do E2E). O script `npm run e2e` usa `tsx` como loader (`node --import tsx ... playwright test`) para permitir que os helpers E2E importem o client Prisma gerado.
- **Banco local:** criado `jusscale_e2e` no Postgres do `docker-compose` e aplicadas as 11 migrations; `.env` local (não versionado) recebeu `E2E_DATABASE_URL` apontando para ele.
- **Validação:** `format:check`, `lint`, `typecheck`, `test` (49 arquivos / 398 testes), `build` e `npm run e2e` (2 testes) passando.
