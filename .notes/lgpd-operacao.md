# LGPD — operação (acompanhamento)

**Status:** documento operacional inicial criado em 28/12/2026; revisão
jurídica pendente (tarefa 1.4/020). Fonte detalhada:
[`docs/RETENCAO-LGPD.md`](../docs/RETENCAO-LGPD.md).

## Em vigor nesta rodada

- Política de retenção proposta por categoria (contas, clientes/atendimentos,
  respostas, arquivos, links, auditoria, rate limit, backups, logs/Sentry) em
  `docs/RETENCAO-LGPD.md`.
- Procedimento de backup/restauração em
  [`docs/BACKUP-E-RECUPERACAO.md`](../docs/BACKUP-E-RECUPERACAO.md), com ensaio
  local verificado em 28/12/2026 (`npm run db:restore-drill`).
- Controles já existentes: arquivamento lógico, expurgo de uploads `PENDENTE`
  > 24h e órfãos, expurgo de rate limit, auditoria append-only sem PII, token
  > hash-only, bucket privado, Sentry sem PII, `.env*`/`.data` fora do git,
  > testes/seed só em banco local e verificação de conta demo/E2E no piloto.

## Pendências para dados reais (1.3/1.4/1.5/020/021)

- Aviso de privacidade com versão registrada na resposta.
- Base legal por finalidade e validação jurídica dos prazos.
- Agendamento dos expurgos e fluxo de pedido do titular (acesso, correção,
  anonimização, eliminação, portabilidade).
- Mecanismo explícito de expurgo/anonimização para tabelas append-only.
- Encarregado (DPO), contratos/DPA com operadores e plano de incidentes
  testado.
- Habilitar/verificar backup automático e PITR no Supabase e agendar ensaio de
  restauração no piloto antes de dados reais.

## Regra vigente

Até concluir a Fase 1 (segurança/LGPD), usar somente dados fictícios em
desenvolvimento, testes, demonstrações e validação com advogados. Nunca
apontar testes/seed para o banco de piloto (`npm run db:target` e
`npm run db:check-pilot`).
