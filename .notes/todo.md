# Todo — JusScale AI

## Norte

Um advogado consegue **cadastrar cliente → criar atendimento → gerar link de coleta → receber dados e documentos → ver tudo organizado no CRM**, com segurança.

## Decisões fechadas

- **19/12/2026** — Decisões do scaffold (Tarefa 001, parte A) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões de env/Prisma/Postgres local (Tarefa 001, parte B) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões de auth/multi-tenant (Tarefa 002, parte A) registradas em `.notes/000-decisoes-tecnicas.md`.
- **19/12/2026** — Decisões de `tenantDb()`/isolamento multi-tenant (Tarefa 002, parte B) registradas em `.notes/000-decisoes-tecnicas.md`.
- Decisões de produto da seção 17 do PRD (D-01 a D-13): pendentes.

## Em Progresso

- [ ] **001 · Fundação — setup** — Partes A (scaffold) e B (env, Prisma e Postgres local) concluídas em 19/12/2026; Parte C (demais itens da Fase 1) pendente.
- [ ] **002 · Auth e multi-tenant** — Partes A (Better Auth, cadastro transacional, telas, proxy, sessão/RBAC, painel e testes) e B (`tenant-context`, `tenantDb()`, `withSession`/`withAdmin`, ESLint contra SQL cru, model `Client` mínimo, testes de isolamento e teste estrutural do schema) concluídas em 19/12/2026; pendências da Fase 1 (CI, Sentry e preview na Vercel) seguem no backlog.

## Aguardando terceiros

- Nada no momento.

## Backlog (blocos)

### Fase 1 · Fundação

- [ ] 001-fundacao-setup (em andamento — Partes A e B concluídas)
- [ ] 002-auth-multitenant (em andamento — Partes A e B concluídas; faltam itens de CI/Sentry/preview da Fase 1)

### Fase 2 · CRM Jurídico

- [ ] 003-crm-clientes
- [ ] 004-crm-atendimentos
- [ ] 005-auditoria

### Fase 3 · Coleta: formulários e links

- [ ] 006-coleta-formularios
- [ ] 007-coleta-link-publico

### Fase 4 · Coleta: respostas e segurança

- [ ] 008-coleta-respostas-uploads
- [ ] 009-coleta-e2e-seguranca

### Marco de validação

- [ ] 010-validacao-pilotos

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

- Nada concluído ainda.
