# 023 · Correção — Edição de formulário publicado

**Status:** ✅ Concluída em 25/12/2026
**Relacionada a:** 006 e 007 (formulários e links públicos)

## Problema

Ao editar um formulário publicado, `updateDraft` mudava `status` de `PUBLICADO` para `RASCUNHO`, mantendo `currentVersion`. Como `listPublishedFormVersions`, `createCollectionLink` e `resolvePublicLink` exigiam `status === "PUBLICADO"`, o formulário sumia das opções de novo link e os links já enviados deixavam de resolver antes da publicação da v2.

## Correção

- Sem migration e sem alteração de dados existentes: a existência de versão publicada passa a ser derivada de `currentVersion > 0`, e o bloqueio continua sendo `status === "ARQUIVADO" || archivedAt !== null`.
- `server/services/collection-links.ts`:
  - `listPublishedFormVersions` lista formulários não arquivados com `currentVersion > 0` e seleciona a versão exata `(formId, currentVersion)`, evitando escolher versão arbitrária quando há múltiplas versões.
  - `createCollectionLink` aceita versão de formulário não arquivado, inclusive quando o formulário está em `RASCUNHO` por ter alterações não publicadas.
- `server/services/public-links.ts`: `resolvePublicLink` continua resolvendo links já enviados enquanto o formulário não estiver arquivado, independentemente de existir rascunho mais novo.
- UI: badge “Alterações não publicadas” no detalhe e texto explícito na edição; a listagem já indicava “Rascunho · última versão publicada vN”.
- Verificação somente leitura nos bancos locais `jusscale` e `jusscale_e2e`: 0 formulários `RASCUNHO` com `currentVersion > 0` e `archivedAt IS NULL` (nenhum dado precisou ser corrigido).

## Testes

- `tests/integration/collection-links.test.ts`: teste de reprodução falhou antes da correção (v1 ausente das opções após editar). Agora cobre editar → listar/criar novo link com v1 → link antigo e novo resolvem a definição da v1 → publicar v2 (opções passam a listar v2, link antigo continua resolvendo) → arquivar (opções somem, novo link é rejeitado com `FormNotPublishedError` e links deixam de resolver). Cobre também arquivar diretamente um formulário com alterações não publicadas (`RASCUNHO` com `currentVersion = 1`): opções somem, novo link é rejeitado e o link existente deixa de resolver.
- `tests/unit/collection-links-service.test.ts` e `tests/unit/public-links-service.test.ts`: expectativas atualizadas para formulário em `RASCUNHO` com versão publicada e bloqueio apenas por arquivamento.
- Verificações finais em 25/12/2026: `format:check`, `lint`, `typecheck` e `build` verdes; `npm test -- --testTimeout=120000` → 49 arquivos / 402 testes passando; `npm run e2e` → 8 testes passando.
