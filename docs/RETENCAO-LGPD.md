# Retenção, exclusão e operação LGPD

**Status:** política operacional inicial (rascunho para revisão jurídica).
Complementa a tarefa 1.4/020 do PRD e **não substitui parecer jurídico**. Até
a conclusão da Fase 1 (segurança/LGPD), desenvolvimento, testes, demonstrações
e validação com advogados usam somente dados fictícios.

## Princípios

- Finalidade e necessidade: coletar apenas o necessário para cada formulário
  e atendimento; não reaproveitar dados para finalidade incompatível.
- Segurança e rastreabilidade: dados sensíveis ficam fora de logs, Sentry e
  analytics; auditoria registra eventos sem valores de resposta/PII.
- Minimização em infraestrutura: o IP de rate limit é apenas HMAC com sal
  rotativo; tokens de coleta são gravados somente como hash; arquivos ficam em
  bucket privado com download autenticado por organização.
- Atendimento ao titular: pedidos de confirmação, acesso, correção,
  anonimização, bloqueio, eliminação ou portabilidade (LGPD, art. 18) devem ser
  localizáveis e executáveis, respeitadas as hipóteses legais de guarda.

## Matriz de retenção (proposta inicial)

Os prazos são as metas operacionais propostas; a validação jurídica (tarefa
1.4/020) deve confirmar prazos legais/prescricionais específicos antes de
dados reais.

| Dados                                            | Onde                                                                             | Prazo enquanto                                                                                                          | Após o prazo/fim da relação                                                                   | Observações técnicas                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Conta, usuários, organizações, membros e sessões | `users`, `organizations`, `memberships`, `accounts`, `sessions`, `verifications` | Conta ativa                                                                                                             | Eliminar/anonimizar em até 30 dias após encerramento, salvo retenção legal                    | Sessões expiram; senhas/segredos não ficam em logs                                           |
| Clientes e atendimentos                          | `clients`, `atendimentos`                                                        | Relação profissional e prazos legais/prescricionais definidos pelo jurídico                                             | Arquivamento lógico hoje; eliminação/anonimização em até 30 dias após pedido ou fim do prazo  | Arquivar (`archivedAt`) não apaga; fluxo de expurgo pendente (020)                           |
| Respostas de formulários                         | `form_responses.answers`                                                         | Necessidade do atendimento/relação                                                                                      | Seguir o prazo do atendimento; eliminar/anonimizar em até 30 dias após pedido ou fim do prazo | `answers` é JSON com dados pessoais; nunca logar                                             |
| Arquivos enviados                                | Metadados em `uploaded_files` + objetos no bucket privado                        | Necessidade do atendimento/relação                                                                                      | Excluir metadados e objetos; prazo do atendimento/pedido                                      | Upload `PENDENTE` tem expurgo de 24 h (script/cron); exclusão de `CONFIRMADO` pendente (020) |
| Links de coleta                                  | `collection_links`                                                               | Até expirar (padrão 7 dias, máximo 30), ser revogado ou usado                                                           | Expurgar após o prazo de guarda do atendimento/resposta                                       | Guarda apenas `tokenHash`; token em claro só é mostrado uma vez                              |
| Registros de auditoria                           | `audit_logs`                                                                     | Prazo de auditoria/defesa proposto: 5 anos após o evento, ou prazo legal aplicável                                      | Expurgo controlado somente por mecanismo explícito em migration (020)                         | Trigger append-only bloqueia UPDATE/DELETE/TRUNCATE comuns; `metadata` é anti-PII            |
| Rate limit                                       | `rate_limit_counters`                                                            | Janela de 60 s                                                                                                          | Expurgo oportunista e função explícita removem janelas expiradas                              | Apenas HMAC do IP com sal rotativo diário; sem IP em claro                                   |
| Backups                                          | Dumps/backups do Supabase e do bucket                                            | Retenção definida em [`BACKUP-E-RECUPERACAO.md`](./BACKUP-E-RECUPERACAO.md) (proposta: diário 30 dias, semanal 90 dias) | Descartes seguros após o prazo                                                                | Restauração deve reaplicar exclusões/anonimizações já atendidas                              |
| Logs e Sentry                                    | Logs de aplicação/provedor e eventos Sentry                                      | Mínimo necessário para operação/segurança (proposta: 30 dias)                                                           | Descarte automático no provedor                                                               | Sem PII, tokens, respostas ou nomes de arquivo por desenho (`lib/sentry.ts`)                 |

Outros resíduos: contas demo são proibidas no piloto e resíduos E2E
(`@e2e.jusscale.test` / `[E2E]`) são verificados por `npm run db:check-pilot`.
Bancos local de desenvolvimento/teste (`jusscale`, `jusscale_e2e`) nunca devem
receber dados reais.

## Implementado hoje x pendências

**Já implementado:**

- Arquivamento lógico de clientes e atendimentos (sem exclusão física).
- Expurgo de uploads `PENDENTE` com mais de 24 h (`purgeExpiredPendingUploads`),
  pronto para cron/script, e de uploads `CONFIRMADO` órfãos de links
  indisponíveis; expurgo explícito/oportunista de rate limit.
- `AuditLog` append-only com triggers no Postgres e metadados sem PII;
  `FormVersion` imutável por trigger.
- Token de coleta hash-only, download autenticado por organização e bucket
  privado com URL pré-assinada curta.
- Sentry sem PII (`dataCollection` desligado + `beforeSend`/`beforeBreadcrumb`)
  e logs sem token/respostas/nomes de arquivo.
- `.env*` e `.data/` fora do git; testes e seed bloqueados contra banco não
  local; verificação de conta demo/E2E no piloto.
- Documentação de backup/restauração e ensaio local de restauração verificado
  (28/12/2026).

**Pendências (mapeadas para 1.3/1.4/1.5 e 020/021/022):**

- Aviso de privacidade visível antes do envio, com versão registrada na
  resposta (1.3/RF-89).
- Base legal por finalidade e revisão jurídica desta política (1.4/RF-90).
- Agendamento das rotinas de expurgo (uploads pendentes/órfãos, rate limit,
  retenção de respostas/arquivos/links) e fluxo de pedido do titular com
  exportação/anonimização/eliminação (1.5/RF-71/RF-91).
- Mecanismo explícito para expurgar/anonimizar `audit_logs` e componentes
  append-only respeitando os triggers, quando os prazos forem definidos.
- Canal do encarregado (DPO), contratos/DPA com operadores (Supabase, Vercel,
  Resend, Sentry) e plano de resposta a incidentes testado.
- Confirmar backup automático/PITR e ensaio de restauração no ambiente de
  piloto antes de dados reais.

## Procedimento para pedido do titular

1. Receber e registrar o pedido no canal oficial do encarregado (sem incluir
   dados sensíveis em ferramentas de terceiros).
2. Confirmar a identidade do solicitante e o vínculo com a organização.
3. Localizar os dados: cliente/atendimento, respostas, arquivos no bucket
   (via `storageKey`), conta/usuário e eventuais registros de auditoria.
4. Avaliar hipóteses de guarda legal/prescricional com o jurídico; quando não
   houver obrigação, corrigir, anonimizar ou eliminar metadados e objetos do
   bucket, revogar links e invalidar sessões pertinentes.
5. Registrar a decisão e a execução na auditoria sem copiar PII para o evento.
6. Responder ao titular nos prazos legais aplicáveis, com linguagem clara, e
   revisar backups conforme a política acima.
7. Em caso de dados em backup que não possa ser restaurado isoladamente,
   garantir que a exclusão/anonimização seja reaplicada antes de qualquer uso
   futuro do backup.

## Incidente de segurança

1. Conter: isolar acesso, revogar links/tokens, rotacionar segredos e chaves
   do storage, invalidar sessões se necessário.
2. Preservar evidências sem expor dados pessoais em logs/Sentry.
3. Avaliar risco e alcance com o jurídico/encarregado e, quando aplicável,
   comunicar titulares e ANPD nos prazos e formas exigidos.
4. Se necessário, restaurar banco/storage conforme
   [`BACKUP-E-RECUPERACAO.md`](./BACKUP-E-RECUPERACAO.md) em ambiente isolado.
5. Documentar causa, impacto, ações e prevenção; testar a correção antes de
   retomar.

## Revisão

Revisar esta política a cada mudança relevante de produto, schema, provedor ou
legislação e, no mínimo, anualmente após a revisão jurídica inicial.
