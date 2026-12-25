# 023 · Destravar o uso (Fase 0)

**Status:** 🔄 Em progresso (0.2 concluída em 25/12/2026; 0.1, 0.4–0.9 pendentes/parciais; 0.3 já entregue na 006)
**Requisitos:** Fase 0 do próximo ciclo (PRD §16.1) — destravar o uso
**Prioridade:** P0 · **Depende de:** 001–009 (base existente)
**Branch:** `023-destravar-uso` (criada a partir da `main` em `45a05a7`)

## Escopo desta rodada

- [x] 0.2 — Corrigir o Painel (023.2)
- [ ] 0.1, 0.4–0.9 — fora desta rodada; status e evidências em `.notes/todo.md`

## 0.2 — Painel com totais, itens recentes e estado vazio condicional

**Status:** ✅ Concluída em 25/12/2026
**Critério de aceite:** com clientes e atendimentos, o Painel mostra totais e itens recentes; o estado vazio só aparece sem dados.

### Implementação

- **Serviço (`server/services/dashboard.ts`):** criado `getDashboardSummary()` usando somente `tenantDb()` e consultas escalares compatíveis com o guard multi-tenant. Retorna `hasAnyData`, `totals` (`activeClients`, `activeMatters`) e os cinco itens mais recentes de clientes e atendimentos (`DASHBOARD_RECENT_LIMIT = 5`), com o cliente anexado aos atendimentos recentes em consulta separada por ids únicos.
- **Regras de arquivamento e status:**
  - `activeClients` = `Client.count({ where: { archivedAt: null } })`.
  - `activeMatters` = `Matter.count({ where: { archivedAt: null, status: { in: ["ABERTO", "EM_ANDAMENTO", "AGUARDANDO_CLIENTE"] } } })` — exclui `CONCLUIDO` e `ARQUIVADO`.
  - `recentClients` = últimos 5 clientes com `archivedAt: null`, ordenados por `createdAt desc, id desc`.
  - `recentMatters` = últimos 5 atendimentos com `archivedAt: null` e `status !== "ARQUIVADO"` (inclui `CONCLUIDO`, que não está arquivado), ordenados por `openedAt desc, id desc`.
  - `hasAnyData` = existe ao menos um `Client`, `Matter` ou `Form` na organização, incluindo arquivados (`count()` sem filtro). O estado vazio só é exibido quando os três totais são zero.
- **UI (`app/(app)/dashboard/page.tsx`):** a página passou a usar `resolvePageOrganization` + `runWithActiveOrganization` (mesmo padrão das demais telas autenticadas, mantendo seletor de organização e `<Suspense>` para Cache Components). Sem dados, mantém o card "Seu painel está vazio" com atalhos para cadastrar cliente, criar atendimento e criar formulário. Com qualquer registro, exibe os cards de totais (clientes ativos e atendimentos ativos) e as listas de clientes e atendimentos recentes com links para os detalhes preservando `?org=`, status traduzido e data formatada em `pt-BR`.
- **Escopo:** sem alteração de schema/migration, sem novas dependências e sem mudanças em formulários, links públicos, respostas ou uploads.

### Decisões registradas

- "Atendimentos ativos" exclui `CONCLUIDO` (além de arquivados); atendimentos concluídos continuam aparecendo em "Atendimentos recentes" por não estarem arquivados.
- O limite de 5 itens recentes foi escolhido por ser simples e suficiente para a visão inicial do Painel.
- O estado vazio considera também formulários (inclusive arquivados) porque a mensagem atual fala em clientes, atendimentos ou coletas; qualquer registro existente oculta o estado vazio, mesmo que os totais ativos fiquem zerados.
- Organização e papel continuam vindo exclusivamente do servidor; nenhuma consulta usa `prismaBase`.

### Testes e verificação

- `tests/unit/dashboard-service.test.ts` (4 testes): filtros e ordenação das consultas, exclusão de `CONCLUIDO` dos ativos, `hasAnyData` com apenas arquivados e sem registros, deduplicação de clientes dos recentes e fallback quando o cliente não é resolvido.
- `tests/integration/dashboard.test.ts` (5 testes, Postgres real): totais e recentes apenas não arquivados com `CONCLUIDO` fora dos ativos, limite de 5 itens, estado vazio apenas sem nenhum registro (incluindo caso só com arquivados e caso só com formulário arquivado) e isolamento entre duas organizações.
- `e2e/dashboard.spec.ts` (1 teste): pela UI, valida estado vazio no cadastro, totais/recentes após criar cliente e atendimento e a permanência do Painel não vazio após arquivar ambos os registros (totais zerados e listas vazias).
- Verificações finais em 25/12/2026: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test -- --testTimeout=120000` (51 arquivos / 408 testes), `npm run build` e `npm run e2e` (9 testes) passando.
