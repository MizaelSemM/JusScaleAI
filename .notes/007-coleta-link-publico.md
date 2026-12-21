# 007 · Coleta — Link público

**Status:** ✅ Concluída em 21/12/2026
**Requisitos:** RF-27…29 (seção 7.3 do PRD), primeira superfície pública
**Prioridade:** P0 · **Depende de:** 006 · **Bloqueia:** 008, 009

## O que fazer

- [x] Schema Prisma + migration `20261220180000_public_collection_links`: `CollectionLink` com `organizationId`, `matterId`, `formVersionId`, `tokenHash @unique`, `status`, `expiresAt`, `revokedAt?`, `createdByUserId`, `lastAccessedAt?`, `accessCount Int @default(0)` e timestamps; `@@unique([id, organizationId])`, índices `(organizationId, matterId)`/`(organizationId, expiresAt)`, FKs compostas para `Matter` e `FormVersion` (`ON DELETE RESTRICT`); `@@unique([id, organizationId])` adicionado em `Matter` para viabilizar a FK
- [x] `lib/collection-token.ts`: token de 32 bytes em base64url, hash SHA-256, comparação em tempo constante, cálculo de estado e expiração (padrão 7 dias, mínimo 1, máximo 30) — funções puras e testadas
- [x] `server/services/collection-links.ts` (autenticado, `tenantDb()`): `createCollectionLink` (valida atendimento/cliente ativos e formulário publicado; devolve o token uma única vez), `listCollectionLinksForMatter`, `listPublishedFormVersions`, `revokeCollectionLink`; mutação + `recordAudit` na mesma `$transaction`
- [x] `server/services/public-links.ts`: único módulo com `prismaBase` (allowlist P-12), resolve `tokenHash → { organizationId, matterId, formVersionId }`, abre `runWithPublicTenant` sem usuário e devolve dados mínimos do formulário ou `null`; atualiza `accessCount`/`lastAccessedAt` atomicamente; sem token em logs
- [x] `lib/tenant-context.ts`: `PublicTenantContext` + `runWithPublicTenant()` e `requireAuthenticatedTenantContext()`; serviços autenticados (`audit`, `clients`, `matters`, `forms`, `collection-links`) passaram a exigir contexto com usuário; `tenantDb()` continua com `requireTenantContext()`
- [x] Auditoria estendida com `collection_link`/`collection_link.created`/`collection_link.revoked`, campos `matterId`/`formVersionId`/`expiresAt`/`status`, `changedFields` sem token/hash/valores; mocks unitários de `tenant-context` atualizados
- [x] UI autenticada: seção "Coleta" no detalhe do atendimento (gerar com formulário publicado e validade, copiar link exibido uma vez, listar estados, revogar) via Server Actions `withSession`
- [x] Rota pública `app/c/[token]/page.tsx` fora de `(app)` e do `proxy.ts`, em `<Suspense>`, com preview somente leitura e aviso de envio indisponível; página genérica `unavailable.tsx` para qualquer falha; headers de segurança em `next.config.ts` (`Referrer-Policy`, `X-Robots-Tag`, `Cache-Control`, `X-Frame-Options`, CSP `frame-ancestors 'none'`)
- [x] `lib/sentry.ts`: `stripCollectionToken()` remove `/c/<token>` de URL, transação e breadcrumbs; sem token em Sentry nem PII
- [x] Rate limit básico em memória por hash de token (60s / 10 requisições), sem IP e sem dependências; risco de não ser distribuído registrado para 009
- [x] Nenhum recebimento de respostas, upload, armazenamento de arquivo, antivírus ou IA (008/009); nenhuma dependência nova; `lib/tenant-relations.ts` intacto

## Testes automatizados

- [x] `tests/unit/collection-token.test.ts`: geração/hash/verificação em tempo constante, estados, expiração e limites de validade
- [x] `tests/unit/collection-links-service.test.ts`: criação com token/hash, auditoria sem valores, validações de atendimento/cliente/formulário, listagem, revogação idempotente, rollback da auditoria
- [x] `tests/unit/public-links-service.test.ts`: resolvedor com mocks, resposta nula idêntica para todos os casos de falha, invalidação por atendimento/cliente, definição inválida, rate limit e ausência de PII/IDs
- [x] `tests/unit/sentry-sanitize.test.ts`: remoção do token de URL/transação/breadcrumbs (inclusive `beforeBreadcrumb`)
- [x] `tests/unit/eslint-prisma-boundary.test.ts`: `public-links.ts` na allowlist e prova de que nenhum outro módulo público foi liberado
- [x] `tests/integration/collection-links.test.ts`: Postgres real (CRUD de link, resolução, tokens inválidos/expirados/revogados idênticos, atendimento concluído/arquivado e cliente arquivado, isolamento entre orgs, FK composta cross-tenant rejeitada, token em claro nunca persistido, `accessCount` atômico, MEMBER cria/revoga, auditoria sem valores)
- [x] `tests/unit/audit-schema.test.ts`, `tests/unit/schema-tenant.test.ts` e mocks de `tenant-context` atualizados; regressões (fundação, auth, multi-tenant, RBAC, CRM, auditoria, formulários, fronteira ESLint e `tenant-isolation`) verdes
- [x] Validação HTTP local com `next start`: `/c/<token>` respondeu 200 com a página genérica e headers de segurança presentes

**✅ Critério de aceite:** `format:check`, `lint`, `typecheck`, `test` (32 arquivos / 225 testes) e `build` passando em 21/12/2026; migration aplicada via `db:deploy` e `prisma migrate diff` sem diferenças.

---

## 📝 Registro (21/12/2026 — concluída)

- **Modelo e imutabilidade**: `CollectionLink` tem `tokenHash` único global, FK composta para `atendimentos` e `form_versions` com `ON DELETE RESTRICT`, e índices por organização+matter e organização+expiração. `Matter` recebeu `@@unique([id, organizationId])` para viabilizar a FK composta. A expiração é derivada de `expiresAt` e a revogação é um `update` idempotente (`status = REVOGADO`, `revokedAt`); reativar = criar novo link, mantendo o antigo revogado.
- **Token e enumeração**: o token é `randomBytes(32)` em base64url, exibido uma única vez ao advogado no estado da action; o banco guarda só o SHA-256. Qualquer falha (token ausente/inexistente/expirado/revogado/formulário não publicado/atendimento ou cliente inativos) retorna o mesmo `null` do `resolvePublicLink`, renderizando a mesma página genérica com status 200 — sem revelar qual caso ocorreu. Não há contagem de tentativas por IP.
- **Exceção P-12 e contexto público**: `server/services/public-links.ts` é o único arquivo adicionado à allowlist de `prismaBase`, com justificativa no `eslint.config.mjs` e teste que prova que os demais módulos públicos continuam bloqueados. O lookup é deliberadamente fora de contexto de tenant; em seguida `runWithPublicTenant(organizationId)` abre o tenant com `userId: null`/`role: null`, sem identidade autenticada. `recordAudit` exige `requireAuthenticatedTenantContext()`, portanto o acesso público nunca gera `AuditLog`; `actorUserId` permanece obrigatório no banco. A adaptação foi explícita e mínima: `TenantContext` manteve sua forma original e o novo tipo público só é usado no resolvedor.
- **Dados expostos**: nome do escritório, título genérico, nome/descrição do formulário e definição validada da `FormVersion`. Nenhum nome/documento/nota do cliente, nenhum ID interno (`matterId`, `formVersionId`, `organizationId`) e nenhum token sai do resolvedor. O contador de acesso é incrementado no próprio link, sem IP/user-agent.
- **Rate limit**: decisão de implementar limite básico em memória, por hash do token (60s/10 acessos), sem dependência nova, sem IP e sem sal — evita PII e coleta de telemetria. Limitação: não é distribuído e reinicia com o processo; para múltiplas instâncias/Vercel, o rate limit real (Firewall/WAF) e a revisão E2E ficam para 009. Nenhuma env var nova foi introduzida.
- **Cabeçalhos e Sentry**: `/c/:token` recebe `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store, max-age=0`, `X-Frame-Options: DENY` e CSP restritiva com `frame-ancestors 'none'`. `stripCollectionToken()` garante que nem mesmo uma exceção não tratada na rota pública envie o token ao Sentry (URL, `transaction` ou breadcrumbs).
- **Riscos e pendências para 008**: o envio das respostas ainda não existe — o cliente vê apenas a estrutura do formulário, com aviso "envio disponível em breve". A 008 deve usar `buildFormResponseSchema(FormVersion)` (006) contra a versão publicada, armazenar respostas apontando para `FormVersion` (nunca para o rascunho), implementar upload privado, validação antivírus/tipo/tamanho de arquivo e vincular as respostas a um link ativo no momento do envio (rechecar expiração/revogação/estado do atendimento e cliente, como já faz a leitura). Para 009: revisão de segurança E2E da superfície pública, rate limit distribuído e auditoria de eventos públicos (se decidido, exigindo alteração explícita de `actorUserId`/schema).
