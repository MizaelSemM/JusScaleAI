# Progresso — JusScale AI

Atualizado em 28/12/2026.

## Estado atual

- Fase 0 (destravar o uso, `023-destravar-uso`): em andamento; 0.2 concluída.
- Fase 1 (segurança/LGPD): parcial; 1.1 concluída e 1.2 parcial. A Fase 5 (IA de leitura de documentos) **não foi iniciada**.
- Fonte de verdade do planejamento: `PRD.md` (seção 16.1) e `.notes/todo.md`.
- Decisões técnicas: `.notes/000-decisoes-tecnicas.md`.

## Validação de base (28/12/2026)

Comandos executados sem alteração de código:

| Comando                | Resultado                                                       |
| ---------------------- | --------------------------------------------------------------- |
| `npx tsc --noEmit`     | passou                                                          |
| `npm run lint`         | passou                                                          |
| `npm run build`        | passou (avisos do Sentry sem token e de tracing do storage E2E) |
| `npm run format:check` | passou                                                          |

Os testes, o seed e o E2E ainda não foram executados nesta rodada; o banco
usado por eles será verificado e isolado antes da primeira execução.

## Itens de endurecimento em andamento

1. [x] Confirmar estado atual (`tsc --noEmit`, lint e build).
2. [ ] Git e `.gitignore` (`.env` e `.data` fora do versionamento).
3. [ ] Separar bancos de desenvolvimento/teste e piloto; impedir conta demo no piloto.
4. [ ] Uploads em bucket privado com download autorizado por organização.
5. [ ] Rate limit compartilhado entre instâncias.
6. [ ] CI (tipos, lint, testes, build), Prettier e Sentry sem dados pessoais.
7. [ ] Documentar backup, recuperação e retenção (LGPD) e testar restauração.
