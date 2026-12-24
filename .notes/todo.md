# Todo — JusScale AI

## Norte

Um advogado consegue **cadastrar cliente → criar atendimento → gerar link de coleta → receber dados e documentos → ver tudo organizado no CRM**, com segurança.

## Decisões fechadas

- **19/12/2026** — Decisões do scaffold (Tarefa 001, parte A) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões de env/Prisma/Postgres local (Tarefa 001, parte B) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões de auth/multi-tenant (Tarefa 002, parte A) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões de `tenantDb()`/isolamento multi-tenant (Tarefa 002, parte B) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões da parte C (CI, Sentry, `.notes/`) registradas em `.notes/000-decisoes-tecnicas.md`.
- **20/12/2026** — Decisões da correção da fundação multi-tenant (P-02/P-08, P-05 e P-12) registradas em `.notes/000-decisoes-tecnicas.md`.
- **20/12/2026** — Decisões de CRM Jurídico — clientes (Tarefa 003) registradas em `.notes/000-decisoes-tecnicas.md`.
- **20/12/2026** — Decisões de CRM Jurídico — atendimentos (Tarefa 004) registradas em `.notes/000-decisoes-tecnicas.md`.
- **20/12/2026** — Decisões de auditoria append-only, schema sem PII, RBAC e escopo (Tarefa 005) registradas em `.notes/000-decisoes-tecnicas.md`.
- **20/12/2026** — Decisões de formulários, versionamento imutável e validação de definição (Tarefa 006) registradas em `.notes/000-decisoes-tecnicas.md`.
- **21/12/2026** — Decisões de link público, token hash-only, exceção P-12, contexto público e rate limit (Tarefa 007) registradas em `.notes/000-decisoes-tecnicas.md`.
- **22/12/2026** — Decisões de envio público de respostas, uploads privados S3, idempotência, magic bytes, auditoria pública e expurgo (Tarefa 008) registradas em `.notes/000-decisoes-tecnicas.md`.
- **23/12/2026** — Correções da Tarefa 008 (teste de integração do rate limit restaurado, vetor SigV4 conhecido e download via redirect 302 assinado) registradas em `.notes/000-decisoes-tecnicas.md`.
- **24/12/2026** — Decisões de E2E/segurança da coleta (009.1–009.4) e da landing page registradas em `.notes/000-decisoes-tecnicas.md`.
- Decisões de produto da seção 17 do PRD: D-04, D-05, D-06, D-10, D-12 e D-13 fechadas para este ciclo em `.notes/000-decisoes-tecnicas.md`; D-01, D-02, D-03, D-07, D-08, D-09 e D-11 permanecem pendentes (fora desta rodada).

## Em Progresso

- [ ] 009-coleta-e2e-seguranca — 009.1 concluída em 24/12/2026 (base E2E com `E2E_DATABASE_URL` dedicado, validação fail-closed de isolamento, cleanup por marcador `[E2E]`/`@e2e.jusscale.test`, pré-requisito de build, revisão/aceite do WIP de `public-links.ts` e scripts E2E); 009.2 concluída em 24/12/2026 (fluxo E2E completo cadastro → CRM → formulário → link → upload → resposta → CRM → download com verificação de banco, token hash-only, auditoria sem PII e bytes do download); 009.3 concluída em 24/12/2026 (E2E de segurança pública: resposta uniforme para links inválidos/expirados/revogados/respondidos, validação de upload no cliente e magic bytes no servidor, rate limit 429 com `Retry-After`/headers/CSP nonce e ausência de token/PII no `E2E_SERVER_LOG`); 009.4 concluída em 24/12/2026 (E2E de isolamento entre duas organizações criadas pela UI: B não acessa cliente/atendimento/formulário/link/respostas nem arquivos de A; `/api/arquivos/[fileId]` de A por B retorna 404 sem `?org=` e 403 com `?org=` de A, sem redirect/URL assinada/auditoria `file.downloaded`; A continua baixando o próprio arquivo; integração rejeita FKs compostas cross-tenant de `FormResponse`/`UploadedFile` e `CollectionLink`); 009.5–009.9 pendentes.

## Aguardando terceiros

- Nada no momento.

## Backlog (blocos)

### Fase 1 · Fundação (concluída)

- [x] 001-fundacao-setup — Partes A (scaffold), B (env, Prisma e Postgres local) e C (CI, Sentry, `.notes/`) concluídas em 19/12/2026.
- [x] 002-auth-multitenant — Partes A e B concluídas em 19/12/2026; pendências da Fase 1 reconciliadas na parte C (CI e Sentry concluídos; preview na Vercel em aberto).

### Fase 2 · CRM Jurídico (concluída)

- [x] 003-crm-clientes
- [x] 004-crm-atendimentos
- [x] 005-auditoria

### Fase 3 · Coleta: formulários e links

- [x] 006-coleta-formularios — concluída em 20/12/2026 (schema/migration `Form`/`FormVersion` com trigger de imutabilidade, `lib/forms/field-types.ts`, `lib/schemas/form.ts` com `buildFormResponseSchema`, `server/services/forms.ts`, auditoria `form.*`, UI `app/(app)/formularios/`, link no `AppNav`, `/formularios/:path*` no `proxy.ts`, testes unitários e integração Postgres real; `format:check`, `lint`, `typecheck`, `test` e `build` passando; commit `feat(forms): implementar formulários e versionamento (006)` + `docs(notes): registrar conclusão da tarefa 006-coleta-formularios`).
- [x] 007-coleta-link-publico — concluída em 21/12/2026 (model `CollectionLink` com FK composta e token hash-only, `lib/collection-token.ts`, serviços autenticado/público com exceção P-12 documentada, contexto público sem usuário, seção "Coleta" no detalhe do atendimento, rota pública `/c/[token]` com headers de segurança e página genérica, sanitização do token no Sentry, rate limit básico; `format:check`, `lint`, `typecheck`, `test` (32 arquivos / 225 testes) e `build` passando).

### Fase 4 · Coleta: respostas e segurança

- [x] 008-coleta-respostas-uploads — concluída em 22/12/2026 (models/migration `FormResponse`/`UploadedFile` com FKs compostas e ator nulo na auditoria, `lib/storage/*` com S3 SigV4 nativo e memória só em testes, allowlist/magic bytes/sanitização, upload direto pré-assinado com finalização no servidor, idempotência por `submissionKey`, serviços públicos e autenticados com download assinado ≤ 60s, auditoria `submission.received`/`file.downloaded` sem PII, expurgo de `PENDENTE` >24h, UI pública funcional e seção "Respostas e documentos"; `format:check`, `lint`, `typecheck`, `test` (42 arquivos / 320 testes) e `build` passando; risco de antivírus real e rate limit distribuído permanecem para 009/piloto).
- [x] 008-correcao (revisão da 008) — concluída em 23/12/2026 (`tests/integration/rate-limit.test.ts` restaurado contra Postgres real cobrindo off-by-one, bloqueio, janela, chaves distintas, concorrência, ausência de IP em claro e expurgo; vetor de teste SigV4 conhecido; download autenticado via redirect 302 para URL assinada ≤ 60s com attachment/nosniff mantendo sessão/organização/auditoria; itens antecipados da 009 e pendências registrados em `.notes/008-coleta-respostas-uploads.md`; `format:check`, `lint`, `typecheck`, `test` (48 arquivos / 385 testes) e `build` passando; sem push na main).
- [ ] 009-coleta-e2e-seguranca

### Marco de validação

- [ ] 010-validacao-pilotos (não é código)

### Fase 5 · Documentos IA

- [ ] 011-documentos-modelos
- [ ] 012-ia-adaptador
- [ ] 013-documentos-geracao-edicao-export

### Fase 6 · Análise IA

- [ ] 014-analise-upload-extracao
- [ ] 015-analise-jobs-assincronos
- [ ] 016-analise-resumo-extracao

### Fase 7 · Assistente IA

- [ ] 017-assistente-conversas
- [ ] 018-assistente-contexto-fontes-limites

### Fase 8 · Endurecimento e piloto

- [ ] 019-revisao-authz-isolamento
- [ ] 020-lgpd-retencao
- [ ] 021-observabilidade-backup
- [ ] 022-piloto

## Concluído

- [x] 001-fundacao-setup — conclusa em 19/12/2026 (Partes A, B e C; `format:check`, `lint`, `typecheck`, `test` e `build` passando; CI, Sentry e `.notes/` concluídos).
- [x] 002-auth-multitenant — conclusa em 19/12/2026 (Partes A e B; isolamento multi-tenant e testes de isolamento verificados; pendências da Fase 1 reconciliadas na parte C de 001).
- [x] Correção da fundação multi-tenant (P-02/P-08 multi-organização, P-05 nested writes e P-12 restrição a `prismaBase`) — concluída em 20/12/2026; `format:check`, `lint`, `typecheck`, `test` (14 arquivos / 84 testes) e `build` passando.
- [x] 003-crm-clientes — concluída em 20/12/2026 (schema/migration `Client` PF/PJ com documento opcional único por organização e arquivamento lógico, schemas Zod, serviço tenant `server/services/clients.ts`, telas `/clientes` com busca/filtro/paginação/CRUD e ações `withSession`/`withAdmin`, navegação preservando organização resolvida no servidor; `format:check`, `lint`, `typecheck`, `test` (18 arquivos / 117 testes) e `build` passando).
- [x] 004-crm-atendimentos — concluída em 20/12/2026 (model `Matter`/tabela `atendimentos` com FK composta para `Client`, máquina de status, schemas Zod, serviço tenant `server/services/matters.ts` sem nested writes e com consultas separadas de cliente, telas `/atendimentos` com listagem/filtros/paginação/criação/edição/detalhe/status/arquivamento, seção de atendimentos no detalhe do cliente, navegação e proxy atualizados; decisão registrada de não incluir responsável nesta tarefa; `format:check`, `lint`, `typecheck`, `test` (22 arquivos / 142 testes) e `build` passando).
- [x] 005-auditoria — concluída em 20/12/2026 (model `AuditLog`/tabela `audit_logs` sem relações/FK, índices por organização/período/entidade/ator e trigger append-only bloqueando UPDATE/DELETE/TRUNCATE; `lib/audit.ts` com `diffChangedFields` sem valores; `lib/schemas/audit.ts` anti-PII; `server/services/audit.ts` com `recordAudit` atômico via `tenantDb()`/`tx`, `listAuditLogs`/`listAuditActors` restritos a `OWNER`/`ADMIN`; instrumentação transacional de `clients.ts`/`matters.ts` nas 9 ações; página `/auditoria` com filtros de entidade/ator/período e paginação via `withAdmin`, link condicional no `AppNav` e `/auditoria/:path*` no `proxy.ts`; decisão de não auditar seleção de organização/`ForbiddenError` na 005, adiado para 019; `format:check`, `lint`, `typecheck`, `test` (25 arquivos / 165 testes) e `build` passando).
- [x] 006-coleta-formularios — concluída em 20/12/2026 (schema/migration `Form`/`FormVersion` com trigger de imutabilidade, `lib/forms/field-types.ts`, `lib/schemas/form.ts` com `buildFormResponseSchema`, `server/services/forms.ts`, auditoria `form.*`, UI `app/(app)/formularios/`, link no `AppNav`, `/formularios/:path*` no `proxy.ts`, testes unitários e integração Postgres real; `format:check`, `lint`, `typecheck`, `test` (28 arquivos / 219 testes) e `build` passando).
- [x] 007-coleta-link-publico — concluída em 21/12/2026 (model `CollectionLink` com FK composta e token hash-only, `lib/collection-token.ts`, serviços autenticado/público com exceção P-12 documentada, contexto público sem usuário, seção "Coleta" no detalhe do atendimento, rota pública `/c/[token]` com headers de segurança e página genérica, sanitização do token no Sentry, rate limit básico; `format:check`, `lint`, `typecheck`, `test` (32 arquivos / 225 testes) e `build` passando).
- [x] 008-coleta-respostas-uploads — concluída em 22/12/2026 (schema/migration `FormResponse`/`UploadedFile` com FKs compostas e `AuditLog.actorUserId` nullable, `lib/storage/*` com adapter S3 SigV4 nativo e memória restrita a testes, allowlist/MIME/magic bytes/sanitização de nome, upload direto por URL pré-assinada com finalização no servidor, idempotência por `submissionKey`, `server/services/public-submissions.ts`, `server/services/responses.ts`, rota de download autenticada com attachment/nosniff, auditoria `submission.received`/`file.downloaded` sem PII, expurgo de uploads `PENDENTE` >24h, UI pública funcional e seção "Respostas e documentos"; `format:check`, `lint`, `typecheck`, `test` (42 arquivos / 320 testes) e `build` passando).
- [x] 008-correcao — revisão da 008 concluída em 23/12/2026 (teste de integração do rate limit restaurado contra Postgres real, vetor SigV4 conhecido, download via redirect 302 para URL assinada ≤ 60s com attachment/nosniff mantendo sessão/organização/auditoria, itens antecipados da 009 e pendências documentados; `format:check`, `lint`, `typecheck`, `test` (48 arquivos / 385 testes) e `build` passando).
- [x] chore-landing-page — concluída em 24/12/2026 (landing page em `app/(marketing)/`, entrada mascarada dos títulos do hero, revelações e barra de progresso no scroll via IntersectionObserver, reduced motion e progressive enhancement, sem dependências novas; `e2e/home.spec.ts` atualizado com 2 testes passando; decisões em `.notes/chore-landing-page.md` e `.notes/000-decisoes-tecnicas.md`).
