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
- **25/12/2026** — Plano do próximo ciclo incorporado ao planejamento oficial: `.notes/plano-de-acao.md` vira a seção 16.1 do `PRD.md` e as novas tarefas/mapeamento entram neste quadro (`023`–`026` + subtarefas `0.1`–`5.4`); decisão registrada em `.notes/000-decisoes-tecnicas.md`.
- **25/12/2026** — Decisões do Painel com totais, recentes e estado vazio condicional (tarefa 0.2 / 023.2) registradas em `.notes/000-decisoes-tecnicas.md`.
- **25/12/2026** — D-07 e D-08 seguem pendentes, com observação do próximo ciclo no PRD §17 (três modelos em Word com revisão jurídica na Fase 3; Word como recorte do ciclo e PDF/editor/IA no roadmap longo).
- **25/12/2026** — Correção da edição de formulário publicado: formulários com `currentVersion > 0` e não arquivados continuam aceitando novos links e resolvendo links já enviados mesmo com alterações não publicadas (`RASCUNHO`); decisão registrada em `.notes/000-decisoes-tecnicas.md` e `.notes/023-correcao-form-publicado.md`.
- **28/12/2026** — Endurecimento para piloto (branch `027-endurecimento-piloto`, itens 1–7): `.gitignore`/`.data` e `.env*` fora do git; bancos dev/teste local separados do piloto com guardas fail-closed e verificação de demo/E2E; storage privado obrigatório em produção; rate limit compartilhado via Postgres comprovado entre conexões; CI/Prettier/Sentry sem PII reforçados; documentação de backup/recuperação/retenção LGPD e ensaio local de restauração verificado. Decisões em `.notes/000-decisoes-tecnicas.md` e `.notes/027-endurecimento-piloto.md`. Sem iniciar a Fase 5 (IA).

## Em Progresso

- [ ] 009-coleta-e2e-seguranca — 009.1 concluída em 24/12/2026 (base E2E com `E2E_DATABASE_URL` dedicado, validação fail-closed de isolamento, cleanup por marcador `[E2E]`/`@e2e.jusscale.test`, pré-requisito de build, revisão/aceite do WIP de `public-links.ts` e scripts E2E); 009.2 concluída em 24/12/2026 (fluxo E2E completo cadastro → CRM → formulário → link → upload → resposta → CRM → download com verificação de banco, token hash-only, auditoria sem PII e bytes do download); 009.3 concluída em 24/12/2026 (E2E de segurança pública: resposta uniforme para links inválidos/expirados/revogados/respondidos, validação de upload no cliente e magic bytes no servidor, rate limit 429 com `Retry-After`/headers/CSP nonce e ausência de token/PII no `E2E_SERVER_LOG`); 009.4 concluída em 24/12/2026 (E2E de isolamento entre duas organizações criadas pela UI: B não acessa cliente/atendimento/formulário/link/respostas nem arquivos de A; `/api/arquivos/[fileId]` de A por B retorna 404 sem `?org=` e 403 com `?org=` de A, sem redirect/URL assinada/auditoria `file.downloaded`; A continua baixando o próprio arquivo; integração rejeita FKs compostas cross-tenant de `FormResponse`/`UploadedFile` e `CollectionLink`); 009.5–009.9 pendentes. Mapeia o próximo ciclo: 1.1 (coberto por 009.4), 1.2 (009.5–009.9) e apoio a 1.7.

## Próximo ciclo — status e evidências (25/12/2026)

Fonte: `.notes/plano-de-acao.md` · Plano oficial: `PRD.md` §16.1 · Status aferido no código e verificado em 25/12/2026, sem alterações de código, banco ou configuração. Legenda: **já feita**, **parcial**, **pendente**, **não verificada**.

### Fase 0 — Destravar o uso (`023-destravar-uso`)

- **0.1 · Erro por campo no formulário público — parcial.** `app/c/[token]/public-form.tsx` valida no cliente, destaca `fieldErrors` e preserva o preenchimento; falhas do servidor viram mensagem genérica em `app/c/[token]/actions.ts` (`GENERIC_ERROR_MESSAGE`), sem vínculo por campo. → 023.1.
- **0.2 · Corrigir o Painel — já feita, verificada em 25/12/2026.** `server/services/dashboard.ts` (`getDashboardSummary`) usa somente `tenantDb()`: totais de clientes ativos (`archivedAt: null`) e atendimentos ativos (`archivedAt: null` e status `ABERTO`/`EM_ANDAMENTO`/`AGUARDANDO_CLIENTE`, excluindo `CONCLUIDO` e `ARQUIVADO`); recentes limitados a 5 clientes e 5 atendimentos não arquivados (atendimentos concluídos não arquivados continuam nos recentes), com cliente anexado em consulta separada; `hasAnyData` conta clientes, atendimentos e formulários sem filtro de arquivamento, então o estado vazio só aparece quando não existe nenhum registro, nem arquivado. `app/(app)/dashboard/page.tsx` passou a usar `resolvePageOrganization` + `runWithActiveOrganization`, mantendo o card "Seu painel está vazio" com atalhos somente sem dados e exibindo cards de totais e listas de recentes com links preservando `?org=` quando há registros. Sem migration, schema ou dependência nova. Evidência automatizada: `tests/unit/dashboard-service.test.ts` (4/4), `tests/integration/dashboard.test.ts` (5/5, Postgres real, incluindo isolamento entre organizações, limite de 5, `CONCLUIDO` fora dos ativos e estado vazio com apenas arquivados/formulário arquivado) e `e2e/dashboard.spec.ts` (1/1, estado vazio → dados → arquivados mantêm Painel não vazio). Verificações finais: `format:check`, `lint`, `typecheck`, `test` (51 arquivos / 408 testes), `build` e `e2e` (9 testes) passando. → 023.2 (concluída).
- **0.3 · Bloquear publicação de formulário sem campos — já feita, verificada em 25/12/2026.** `server/services/forms.ts` (`publishForm`) rejeita `draftDefinition.fields.length === 0` com `FormWithoutFieldsError` (“Adicione ao menos um campo antes de publicar o formulário.”) antes de criar `FormVersion` ou atualizar `currentVersion`; `publishFormAction` captura o `DomainError` e `form-management-buttons.tsx` exibe a mensagem em `role="alert"`. Tentativa de reprodução no HEAD em banco temporário: publicação inicial sem campos bloqueada (permanece `RASCUNHO`, `currentVersion=0`, 0 versões); no fluxo de nova versão, formulário com 1 campo publicado como v1, editado para 0 campos (volta a `RASCUNHO` mantendo v1) e publicação bloqueada (mantém v1/`currentVersion=1`). Caminhos revisados: `createForm`/`duplicateForm` sempre criam `RASCUNHO`; `updateDraft` só rebaixa `PUBLICADO`→`RASCUNHO` e nunca publica; `publishForm` é o único caminho que cria `FormVersion`/define `PUBLICADO`; `collection-links.ts`/`public-links.ts` usam a última versão publicada (`currentVersion > 0`) de formulários não arquivados, mesmo quando há alterações não publicadas (correção de 25/12/2026 em `.notes/023-correcao-form-publicado.md`). A ocorrência relatada em 24/12 não se reproduziu neste HEAD e os bancos locais (`jusscale`, `jusscale_e2e`) não têm formulário publicado nem versão com 0 campos. Ressalva: `formDefinitionSchema` aceita `fields: []` e não há constraint no banco, então uma `FormVersion` vazia legada/inserida fora do app ainda seria aceita por `resolvePublicLink`/`listPublishedFormVersions`. Evidência automatizada: `tests/integration/forms.test.ts` (4/4 passando) e `tests/unit/forms-service.test.ts` (18/18 passando). → 023.3 (já em 006).
- **0.4 · Padronizar fuso horário — parcial.** `app/(app)/auditoria/page.tsx` e demais telas usam `Intl.DateTimeFormat` sem `timeZone` fixo; `app/(app)/atendimentos/[id]/responses-section.tsx` usa `UTC` em uma das formatações, gerando horários divergentes entre telas/auditoria. → 023.4.
- **0.5 · Busca sem diferenciar acentos — pendente.** `server/services/clients.ts` busca apenas com `contains`/`mode: "insensitive"`; não há `unaccent` nem normalização equivalente. → 023.5.
- **0.6 · Máscara de telefone e aviso de nome repetido — pendente.** `lib/schemas/client.ts` e `lib/schemas/form.ts` normalizam telefone no servidor, mas `app/(app)/clientes/client-form.tsx` e `app/c/[token]/public-form.tsx` não aplicam máscara; não há aviso de nome repetido que permita continuar. → 023.6.
- **0.7 · Confirmar antes de arquivar ou revogar — pendente.** `app/(app)/formularios/form-management-buttons.tsx` arquiva direto e `app/(app)/atendimentos/[id]/collection-section.tsx` revoga direto; não há `confirm`/diálogo de confirmação. → 023.7.
- **0.8 · Acabamentos — parcial.** A auditoria exibe `actorUserId` em vez do nome do autor em `app/(app)/auditoria/page.tsx`; “Sair” só aparece em `app/(app)/dashboard/page.tsx` e `app/(app)/organization-selector.tsx` (não no layout/nav); `app/c/[token]/public-form.tsx` exibe o badge técnico `FORM_FIELD_TYPE_LABELS[field.type]`; fuso pendente em 0.4. → 023.8.
- **0.9 · Medir a lentidão — pendente.** Não há medição de tempos das telas principais; `sentry.server.config.ts` está com `tracesSampleRate: 0` e sem instrumentação de performance. → 023.9.

### Fase 1 — Segurança e LGPD (antecipada; mapeia 002/008/009/019/020/021/022)

- **1.1 · Testar isolamento entre escritórios — já feita, verificada em 25/12/2026.** `tests/integration/tenant-isolation.test.ts` e `e2e/organization-isolation.spec.ts` (009.4) provam isolamento entre contas/organizações, incluindo URLs, IDs, API de arquivos e FKs compostas. Execução em 25/12/2026 no HEAD `2f6e235`: `npx vitest run tests/integration/tenant-isolation.test.ts` → 1 arquivo / 9 testes passaram; `npm run e2e -- e2e/organization-isolation.spec.ts` → 1 teste passou (30,6s), contra Postgres local. O build `.next` usado no E2E (BUILD_ID de 24/12 14:37) foi gerado na branch `001-fundacao-setup` em `fdbf4d5`, cuja árvore é idêntica ao HEAD (`git diff fdbf4d5..HEAD` vazio); não há hash de commit embutido no build. → 002 + 009.4 (revisão ampliada em 019).
- **1.2 · Testar e proteger o upload — parcial.** `lib/storage/types.ts`, `lib/storage/file-policy.ts` e `server/services/public-submissions.ts` validam allowlist, tamanho, magic bytes/OOXML e vínculo; `app/api/arquivos/[fileId]/route.ts` exige sessão/organização e faz redirect 302 assinado. **Pendências da 1.2:** (1) **divergência `.doc`/`.xls`** — a decisão D-06 fechada para este ciclo inclui `doc` e `xls`, mas `ALLOWED_FILE_EXTENSIONS` (`lib/storage/types.ts`) e `EXTENSION_RULES` (`lib/storage/file-policy.ts`) só aceitam `docx`/`xlsx` (o detector de assinatura reconhece OLE, porém nenhuma extensão permitida usa `kind: "ole"`), então `.doc`/`.xls` são rejeitados hoje; alinhar código ou decisão antes de dados reais; (2) **antivírus inativo** — `lib/storage/scan.ts` (`scanFile`) é no-op e retorna sempre `NAO_VERIFICADO`, deixando todo upload baixável com aviso sem varredura real (provedor a definir em 009.5–009.9); (3) CORS/bucket S3, agendamento do expurgo e demais itens 009.5–009.9. → 008 + 009.5–009.9.
- **1.3 · Aviso de privacidade no formulário público — pendente.** `app/c/[token]/public-form.tsx` não exibe aviso de privacidade/finalidade antes do envio; `prisma/schema.prisma` (`FormResponse`) não guarda versão do aviso; a landing só menciona privacidade em `app/(marketing)/page.tsx`. → 020 (antecipada; RF-89).
- **1.4 · Definir base legal por finalidade — parcial.** Exigência em `PRD.md` §12/§16.1; em 28/12/2026 foram criados `docs/RETENCAO-LGPD.md` (política operacional inicial, a validar juridicamente) e `.notes/lgpd-operacao.md`; a base legal por finalidade e a revisão jurídica continuam pendentes; é pré-requisito para 2.1–2.3 e para dados reais. → 020 + 010 (rodada inicial; validação jurídica).
- **1.5 · Retenção e exclusão — parcial.** Existem arquivamento lógico em `server/services/clients.ts`/`server/services/matters.ts`, expurgo de uploads `PENDENTE` >24h em `server/services/public-submissions.ts` (sem agendamento), `AuditLog` append-only e, em 28/12/2026, matriz de retenção proposta e fluxo de pedido do titular documentados em `docs/RETENCAO-LGPD.md`; faltam validação jurídica dos prazos, agendamento dos expurgos e fluxo operacional de exclusão/anonimização (inclusive append-only e backups). → 020.
- **1.6 · Backup e restauração — parcial (ensaio local concluído).** Em 28/12/2026 foram criados `docs/BACKUP-E-RECUPERACAO.md` e `scripts/db-restore-drill.mjs` (`npm run db:restore-drill`); o ensaio local contra `localhost:5432/jusscale` gerou backup custom-format, restaurou em `jusscale_restore_verify_20261228t162513z` (preservado) e comparou 16 tabelas, 17.317 linhas, 11 migrations e 4 triggers idênticos à origem. Faltam habilitar/confirmar backup automático/PITR do Supabase e agendar ensaio equivalente no piloto antes de dados reais. → 021.
- **1.7 · Testar no celular — pendente.** `playwright.config.ts` só tem `Desktop Chrome`; não há teste do fluxo público em Android/iPhone nem envio de foto em dispositivo real. → 009 (quando automatizável) + 022.

### Fase 2 — Qualificação completa (`024-qualificacao-completa`)

- **2.1 · Ampliar cadastro PF — pendente.** `prisma/schema.prisma` (`Client`) tem só `personType`, `name`, `email`, `phone`, `document`, `notes` e `archivedAt`; faltam nacionalidade, estado civil/união estável, profissão, RG/órgão emissor, nascimento e endereço completo. Condicionada à validação jurídica da 1.4. → 024.1.
- **2.2 · Cadastro PJ e representante — pendente.** `Client` PJ não tem sede nem qualificação de quem assina; não há relação de representante em `prisma/schema.prisma`. Condicionada à 1.4. → 024.2.
- **2.3 · Representante de menor ou incapaz — pendente.** Não há vínculo entre cliente representado e representante no schema nem nos serviços (`prisma/schema.prisma`, `server/services/clients.ts`). Condicionada à 1.4. → 024.3.
- **2.4 · Dados do escritório e advogados — pendente.** `Organization` tem só `name`; `prisma/schema.prisma`/`server/services` não guardam OAB/UF, endereço ou e-mail reutilizáveis em documentos; não há tela de configurações do escritório. → 024.4.
- **2.5 · Mapear campo do formulário para o cadastro — pendente.** `lib/forms/field-types.ts` define campos só com `id`, `type`, `label`, `helpText`, `required`, `order` e `options` (sem destino no cadastro); `prisma/schema.prisma` (`Form`/`FormVersion`/`FormResponse`) não guarda mapeamento. → 024.5.
- **2.6 · Conferência antes de gravar — pendente.** `server/services/responses.ts` exibe a resposta mais recente no CRM (`app/(app)/atendimentos/[id]/responses-section.tsx`), mas não há comparação atual × novo, aceite/recusa por campo nem auditoria de mesclagem. → 024.6.
- **2.7 · Modelos prontos de coleta PF e PJ — pendente.** `prisma/seed.ts` é vazio e não há modelos/templates de formulário PF/PJ em `server/services/forms.ts` nem nos dados iniciais. → 024.7.

### Fase 3 — Kit de documentos em Word (`011-documentos-modelos` + `013-documentos-geracao-edicao-export`, recorte do ciclo)

- **3.1 · Redigir e revisar os três modelos — pendente.** Não há modelos de procuração, contrato de honorários ou declaração de hipossuficiência no repositório; `prisma/schema.prisma` não tem `Document`/`DocumentTemplate` e `server/services/documents` está vazio. Depende de validação jurídica (textos aprovados por advogado). → 011.
- **3.2 · Dados do atendimento — pendente.** `Matter` (`prisma/schema.prisma`) tem `title`, `description`, `area` e status/datas; não tem objeto, poderes, honorários, forma de pagamento ou foro. → 011 + 004.
- **3.3 · Geração em Word — pendente.** `package.json` não tem biblioteca de geração DOCX e `server/services/documents` está vazio; nenhuma substituição de variáveis/formatação implementada. → 013 (recorte Word).
- **3.4 · Valor por extenso e numeração — pendente.** Não há utilitário de valor por extenso nem controle de numeração de documentos em `lib/`/`server/services/`. → 013.
- **3.5 · Bloquear documento incompleto — pendente.** Não há geração de documentos nem lista de campos faltantes/atalho para o campo (`server/services/documents` vazio). → 013.
- **3.6 · Histórico de documentos — pendente.** `prisma/schema.prisma` não tem modelo de documento/versão de geração; não há registro de versão do modelo, data e autor. → 013.

### Fase 4 — Avisos e acompanhamento (`025-avisos-acompanhamento`)

- **4.1 · Aviso de resposta recebida — pendente.** `lib/email.ts` só envia redefinição de senha; `server/services/public-submissions.ts` (`submitResponse`) não dispara e-mail nem notificação no sistema; não há model `Notification`. → 025.1.
- **4.2 · Status automático — pendente.** `server/services/collection-links.ts` cria link sem alterar status do atendimento; `server/services/public-submissions.ts` submete resposta sem mudar status; `server/services/matters.ts` só muda status por ação manual (`changeStatus`). → 025.2 (integra 004).
- **4.3 · Fila de pendências no Painel — pendente.** `app/(app)/dashboard/page.tsx` é estado vazio fixo; não há consulta de respostas a conferir, links a vencer ou atendimentos parados. → 025.3 (integra 023/0.2).
- **4.4 · Lembrete ao cliente — pendente.** `app/(app)/atendimentos/[id]/collection-section.tsx` só cria/copia/revoga link; `lib/email.ts` não tem lembrete; `server/services/collection-links.ts` não tem reenvio/novo link de lembrete. → 025.4.

### Fase 5 — IA de leitura de documentos (`012-ia-adaptador` para 5.1; `026-ia-leitura-documentos` para 5.2–5.4)

- **5.1 · Avaliar fornecedor — pendente.** `lib/ai/` contém apenas `.gitkeep`, `server/services/ai` está vazio; `package.json` não tem SDK de IA e `lib/env.ts` não tem configuração de provedor; não há avaliação de tratamento/retenção/treino/custo registrada. → 012.
- **5.2 · Extrair dados de RG, CNH e comprovante — pendente.** Não há OCR/extração, upload de documentos não é lido por IA (`lib/ai/` vazio; `prisma/schema.prisma` sem `AIJob`/modelos de análise) nem tela de conferência da 2.6. Depende de 5.1 e 1.4. → 026.1.
- **5.3 · Medir precisão — pendente.** Não há amostra autorizada, harness de avaliação nem meta definida; `tests/unit`/`tests/integration` não cobrem extração por campo. → 026.2.
- **5.4 · Caminho sem IA — pendente.** Depende de 5.2: não existe fluxo de sugestão de IA para garantir fallback manual; o preenchimento manual existe apenas no formulário público cadastral (`app/c/[token]/public-form.tsx`) e no CRM. → 026.3.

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
- [ ] 009-coleta-e2e-seguranca — 009.1–009.4 concluídas; 009.5–009.9 pendentes; mapeia 1.1 (009.4), 1.2 (009.5–009.9) e apoio a 1.7.

### Marco de validação

- [ ] 010-validacao-pilotos (não é código) — rodada inicial de 3–5 advogados em paralelo à Fase 0 (PRD §16.1) e validação ampla após a Fase 4 preservada.

### Fase 5 · Documentos IA

- [ ] 011-documentos-modelos — mapeia 3.1/3.2 do próximo ciclo (modelos e dados do atendimento); biblioteca completa permanece no roadmap longo.
- [ ] 012-ia-adaptador — mapeia 5.1 do próximo ciclo (avaliação de fornecedor).
- [ ] 013-documentos-geracao-edicao-export — recorte do próximo ciclo = geração Word do kit (3.3–3.6); PDF/editor/IA de documentos ampla permanecem no roadmap longo.

### Fase 6 · Análise IA

- [ ] 014-analise-upload-extracao
- [ ] 015-analise-jobs-assincronos
- [ ] 016-analise-resumo-extracao

### Fase 7 · Assistente IA

- [ ] 017-assistente-conversas
- [ ] 018-assistente-contexto-fontes-limites

### Fase 8 · Endurecimento e piloto

- [ ] 019-revisao-authz-isolamento — revisão ampliada de authz/isolamento; complementa 1.1/1.2 do próximo ciclo (com 002/008/009).
- [ ] 020-lgpd-retencao — mapeia 1.3, 1.4 e 1.5 do próximo ciclo (antecipadas na Fase 1); retenção/exclusão continua no roadmap.
- [ ] 021-observabilidade-backup — mapeia 1.6 (backup/restauração) do próximo ciclo.
- [ ] 022-piloto — apoio a 1.7 (teste mobile real) e validação ampla após a Fase 4.

### Próximo ciclo · Fases 0–5 (incorporado em 25/12/2026)

- [ ] 023-destravar-uso — Fase 0 (0.1–0.9; 0.3 já atendida pela 006); status/evidências na seção “Próximo ciclo” acima.
- [ ] 024-qualificacao-completa — Fase 2 (2.1–2.7); dados sensíveis/qualificação/representante condicionados à validação jurídica da 1.4.
- [ ] 025-avisos-acompanhamento — Fase 4 (4.1–4.4).
- [ ] 026-ia-leitura-documentos — Fase 5 (5.2–5.4; 5.1 mapeia 012); sugestões revisáveis e nada gravado automaticamente.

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
- [x] 023-correcao-form-publicado — concluída em 25/12/2026 (editar formulário publicado não derruba mais a última versão publicada: `listPublishedFormVersions`/`createCollectionLink`/`resolvePublicLink` usam `currentVersion > 0` e bloqueiam somente arquivamento; seleção determinística da versão `(formId, currentVersion)`; badge “Alterações não publicadas” no detalhe e texto na edição; teste de reprodução em `tests/integration/collection-links.test.ts`, unitários atualizados; sem migration e sem dados afetados nos bancos locais; `format:check`, `lint`, `typecheck`, `test`, `build` e `e2e` verdes; detalhes em `.notes/023-correcao-form-publicado.md`).
- [x] chore-landing-page — concluída em 24/12/2026 (landing page em `app/(marketing)/`, entrada mascarada dos títulos do hero, revelações e barra de progresso no scroll via IntersectionObserver, reduced motion e progressive enhancement, sem dependências novas; `e2e/home.spec.ts` atualizado com 2 testes passando; decisões em `.notes/chore-landing-page.md` e `.notes/000-decisoes-tecnicas.md`).
- [x] 027-endurecimento-piloto — concluída em 28/12/2026 na branch `027-endurecimento-piloto` (itens 1–7 com um commit por item: validação base; `.gitignore` para `.env`/`.data`; bancos dev/teste × piloto com guardas locais e `db:check-pilot`; storage privado obrigatório em produção e doc de download por organização; rate limit Postgres compartilhado testado entre conexões; CI/Prettier/Sentry sem PII; docs de backup/recuperação/retenção LGPD e ensaio local de restauração verificado). `format:check`, `lint`, `typecheck`, `test` (52 arquivos / 419 testes) e `build` passando; sem iniciar a Fase 5 (IA). Detalhes em `.notes/027-endurecimento-piloto.md`.
