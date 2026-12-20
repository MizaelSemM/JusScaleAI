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
- Decisões de produto da seção 17 do PRD (D-01 a D-13): pendentes.

## Em Progresso

- Nada no momento.

## Aguardando terceiros

- Nada no momento.

## Backlog (blocos)

### Fase 1 · Fundação (concluída)

- [x] 001-fundacao-setup — Partes A (scaffold), B (env, Prisma e Postgres local) e C (CI, Sentry, `.notes/`) concluídas em 19/12/2026.
- [x] 002-auth-multitenant — Partes A e B concluídas em 19/12/2026; pendências da Fase 1 reconciliadas na parte C (CI e Sentry concluídos; preview na Vercel em aberto).

### Fase 2 · CRM Jurídico

- [x] 003-crm-clientes
- [x] 004-crm-atendimentos
- [ ] 005-auditoria

### Fase 3 · Coleta: formulários e links

- [ ] 006-coleta-formularios
- [ ] 007-coleta-link-publico

### Fase 4 · Coleta: respostas e segurança

- [ ] 008-coleta-respostas-uploads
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
