# Progresso — JusScale AI

Atualizado em 28/12/2026.

## Estado atual

- Fase 0 (destravar o uso, `023-destravar-uso`): em andamento; 0.2 concluída.
- Fase 1 (segurança/LGPD): parcial; 1.1 concluída e 1.2 parcial. A Fase 5 (IA de leitura de documentos) **não foi iniciada**.
- Fonte de verdade do planejamento: `PRD.md` (seção 16.1) e `.notes/todo.md`.
- Decisões técnicas: `.notes/000-decisoes-tecnicas.md`.

## Validação (28/12/2026)

| Comando                    | Resultado                                                                           |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `npx tsc --noEmit`         | passou                                                                              |
| `npm run lint`             | passou                                                                              |
| `npm run format:check`     | passou                                                                              |
| `npm run test`             | 52 arquivos / 419 testes passando (contra Postgres local)                           |
| `npm run build`            | passou (avisos do Sentry sem token e de tracing do storage E2E)                     |
| `npm run db:seed`          | passou no banco local (sem conta demo)                                              |
| `npm run db:target`        | dev/teste local; piloto em `.env.pilot` (Supabase, não local)                       |
| `npm run db:check-pilot`   | 0 contas demo e 0 resíduos E2E no piloto                                            |
| `npm run db:restore-drill` | restauração local verificada (16 tabelas, 17.317 linhas, 11 migrations, 4 triggers) |

Os testes, o seed e o ensaio de restauração rodaram contra o PostgreSQL local
(`jusscale`/`jusscale_e2e`); o E2E não foi reexecutado nesta rodada. O banco
de piloto (Supabase) só recebeu leitura de verificação.

## Itens de endurecimento desta rodada

1. [x] Confirmar estado atual (`tsc --noEmit`, lint e build).
2. [x] Git e `.gitignore` (`.env` e `.data` fora do versionamento).
3. [x] Separar bancos de desenvolvimento/teste e piloto; impedir conta demo no piloto.
4. [x] Uploads em bucket privado com download autorizado por organização.
5. [x] Rate limit compartilhado entre instâncias.
6. [x] CI (tipos, lint, testes, build), Prettier e Sentry sem dados pessoais.
7. [x] Documentar backup, recuperação e retenção (LGPD) e testar restauração.

Pendências para dados reais: validação jurídica da base legal/retenção (1.4/020),
agendamento dos expurgos e fluxo de pedido do titular (1.5/020), aviso de
privacidade versionado (1.3) e ensaio de restauração no Supabase/piloto antes do
piloto com dados reais (021). A Fase 5 (IA) permanece não iniciada.
