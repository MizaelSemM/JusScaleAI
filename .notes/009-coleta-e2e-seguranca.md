# 009 · Coleta — E2E e segurança

**Status:** 🔄 Em progresso (009.1–009.4 concluídas; 009.5–009.9 pendentes)
**Requisitos:** Fase 4 · Coleta (PRD seções 5 e 7) — E2E, segurança e isolamento
**Prioridade:** P0 · **Depende de:** 008

## Escopo desta rodada

- [x] 009.1 — Base E2E com banco dedicado, cleanup seguro, revisão do WIP e pré-requisito de build
- [x] 009.2 — E2E completo: cadastro → cliente → atendimento → formulário → link → upload → envio → CRM → download
- [x] 009.3 — E2E de segurança pública: links inválidos/expirados/revogados/respondidos, validação de upload, rate limit 429 + headers, logs sem token/PII
- [x] 009.4 — E2E/isolamento entre organizações, incluindo `fileId` alheio, links, respostas e FKs compostas
- [ ] 009.5–009.9 — pendentes (fora desta rodada): provedor de antivírus real, CORS/bucket S3, agendamento do expurgo, preview/validação em ambiente real e demais endurecimentos.

## 009.1 — Base E2E e banco dedicado

- **WIP revisado e aceito:** `playwright.config.ts`, `scripts/e2e-server.mjs`, `tests/helpers/e2e-global-teardown.ts`, `server/services/public-links.ts` e `tests/unit/public-links-service.test.ts`. Em `public-links.ts`, o link já respondido passou a chamar `rejectUnavailable(ip)`, recebendo a mesma resposta genérica, contagem `token_invalid` e atraso progressivo de token inválido; sem discordância (fecha diferença observável por timing/rate limit).
- **Banco dedicado:** `E2E_DATABASE_URL` (documentada em `.env.example` e validada em `lib/env.ts`) é obrigatória. `playwright.config.ts`, `scripts/e2e-server.mjs` e `tests/helpers/e2e-db.ts` recusam executar se a variável faltar, se `VERCEL_ENV=production` ou se apontar para o mesmo banco de `DATABASE_URL`/`DIRECT_URL` (comparação canônica host:porta/banco, ignorando credenciais/query/schema). O wrapper do servidor troca `DATABASE_URL`/`DIRECT_URL` apenas no processo filho do Next, após validar o isolamento.
- **Cleanup seguro:** `cleanupLeftoverE2eData()` só remove organizações com prefixo `[E2E] ` e usuários `@e2e.jusscale.test` (helpers `e2eMarkerName`/`e2eEmail`), em ordem compatível com FKs `RESTRICT`; preserva dados não marcados. `audit_logs`, `form_versions` e formulários publicados permanecem por imutabilidade/append-only (mesmo critério dos testes de integração; sem SQL cru para burlar triggers).
- **Build como pré-requisito:** `scripts/e2e-server.mjs` falha com instrução clara se `.next/BUILD_ID` não existir (`npm run build` antes do E2E). O script `npm run e2e` usa `tsx` como loader (`node --import tsx ... playwright test`) para permitir que os helpers E2E importem o client Prisma gerado.
- **Banco local:** criado `jusscale_e2e` no Postgres do `docker-compose` e aplicadas as 11 migrations; `.env` local (não versionado) recebeu `E2E_DATABASE_URL` apontando para ele.
- **Validação:** `format:check`, `lint`, `typecheck`, `test` (49 arquivos / 398 testes), `build` e `npm run e2e` (2 testes) passando.

## 009.2 — E2E completo do fluxo de coleta

- **Helpers (`e2e/support/collection.ts`):** `signupViaUi`, `createClientViaUi`, `createMatterViaUi`, `createPublishedFormViaUi`, `createCollectionLinkViaUi`, `completePublicFormViaUi`, `uniqueSuffix`, `minimalPdfBytes` e `E2E_PASSWORD`. Dados sempre marcados com `[E2E]`/`@e2e.jusscale.test` para o cleanup do teardown; seletores escopados no DOM real (`main`, labels ancorados, `span` exato para "Concluído").
- **Spec (`e2e/collection-flow.spec.ts`):** cadastro pela UI, criação de cliente e atendimento no CRM, formulário publicado com campos texto + arquivo, geração do link. Verifica no banco organização/cliente/atendimento/formulário/versão, token apenas como hash SHA-256 (`tokenHash` nunca contém o token), link `ATIVO`. Em contexto de navegador separado (público), envia resposta com PDF mínimo e confirma a tela de link não reutilizável. Verifica `FormResponse`/`UploadedFile` (FKs/organização, `storageKey` sem nome, arquivo `CONFIRMADO`, `answers` referenciando o fileId), seção "Respostas e documentos" no CRM (resposta, nome do arquivo, status de verificação, aviso e "Concluído"), download efetivo do PDF com bytes idênticos e auditorias `submission.received` e `file.downloaded` sem PII (nome da resposta/arquivo ausentes do JSON).
- **Validação:** `format:check`, `lint`, `typecheck`, `test` (49 arquivos / 398 testes), `build` e `npm run e2e` (3 testes: 2 da landing page + fluxo completo) passando.

## 009.3 — E2E de segurança pública

- **Specs (`e2e/public-security.spec.ts`):** quatro testes com IPs sintéticos únicos (`x-forwarded-for` em faixa de benchmark) para isolar contadores de rate limit entre testes paralelos.
  1. **Uniformidade de indisponibilidade:** cria links expirado (expiração no banco), revogado (botão "Revogar" na UI) e respondido (envio público real) e compara a resposta pública de token inválido/expirado/revogado/respondido: status 200, mesmo texto `main` ("Link indisponível" + mesma descrição genérica), sem vazar formulário, cliente, organização, resposta ou token.
  2. **Validação de upload:** bloqueia no cliente extensão fora da allowlist (`.exe`), arquivo vazio e arquivo > 10 MB sem criar registros; envia `.pdf` com bytes forjados (sem assinatura PDF) e confirma rejeição do servidor após o PUT, com registro mantido `PENDENTE`/`NAO_VERIFICADO`; envio com arquivo em erro é bloqueado; após remover o forjado e enviar PDF válido, confirma e submete apenas o arquivo válido.
  3. **Rate limit 429 + headers:** 10 leituras de token inválido retornam 200 com headers públicos (`Referrer-Policy`, `X-Robots-Tag`, `Cache-Control: no-store`, `X-Frame-Options`, `X-Content-Type-Options`) e CSP com nonce por request (nonce diferente entre requisições, `strict-dynamic`, `object-src`/`base-uri`/`frame-ancestors` restritivos); a 11ª retorna 429 com `Retry-After` (1–60s), corpo genérico e os mesmos headers/CSP.
  4. **Logs sem token/PII:** após criar link, enviar resposta com nome/arquivo únicos e acessar token inválido, lê `E2E_SERVER_LOG` e garante que tokens (válido/inválido), resposta, nome do arquivo, cliente, organização, e-mail, usuário e IP sintético não aparecem no log.
- **Validação:** `format:check`, `lint`, `typecheck`, `test` (49 arquivos / 398 testes), `build` e `npm run e2e` (7 testes) passando. Nenhuma alteração de comportamento da aplicação foi necessária.

## 009.4 — Isolamento entre organizações

- **Spec (`e2e/organization-isolation.spec.ts`):** duas organizações criadas pela UI em contextos de navegador separados, com marcadores `[E2E]`/`@e2e.jusscale.test` para o cleanup. A org A cria cliente, atendimento, formulário, link e envia resposta pública com PDF; a org B:
  - acessa as URLs de cliente/atendimento/formulário de A sem `?org=` (tenant da própria B) e recebe as páginas de "não encontrado"; com `?org=<orgA>`, o seletor bloqueia com "Você não tem acesso a esta organização." sem exibir dados de A;
  - acessa o link público de A já respondido e recebe a resposta genérica "Link indisponível", sem vazar formulário, cliente ou organização;
  - chama `/api/arquivos/[fileId]` de A com a própria sessão: sem `?org=` recebe 404; com `?org=<orgA>` recebe 403; ambos sem `Location`/URL assinada, com `X-Content-Type-Options: nosniff` e `Cache-Control: private, no-store, max-age=0`, e sem auditoria `file.downloaded`;
  - a org A continua baixando o próprio arquivo: API responde 302 para URL assinada (`/api/e2e-storage/...`, `sig`, `exp` ≤ 60s, `disposition=attachment`), os bytes baixados são idênticos ao PDF enviado e `file.downloaded` é auditado uma única vez para a org A sem PII.
- **Integração:** `tests/integration/public-submissions.test.ts` rejeita via `P2003` (uma FK cruzada por caso) `FormResponse` com link/atendimento/versão de outra organização e `UploadedFile` com link/resposta de outra organização; `tests/integration/collection-links.test.ts` cobre as combinações de FK composta de `CollectionLink` e bloqueio de listagem/criação/revogação cross-tenant.
- **Validação:** `format:check`, `lint`, `typecheck`, `test` (49 arquivos / 399 testes), `build` e `npm run e2e` (8 testes) passando com override de `DATABASE_URL`/`DIRECT_URL` para o Postgres local e `E2E_DATABASE_URL` (`jusscale_e2e`). Nenhuma falha de isolamento/segurança foi encontrada; nenhum comportamento da aplicação foi alterado.
