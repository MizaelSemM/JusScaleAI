# Pull Request — JusScale AI

## Resumo

Descreva aqui o que este PR entrega e por quê.

## Tarefa

Qual tarefa/issue deste PR está implementando? (ex.: `001-fundacao-setup`, parte C1)

## Checklist antes de merge

- [ ] Branch criada a partir da `main` (`NNN-slug`), sem push direto na principal
- [ ] `npm run format:check` passou
- [ ] `npm run lint` passou
- [ ] `npm run typecheck` passou
- [ ] `npm run test` passou
- [ ] `npm run build` passou
- [ ] Testes unitários e de integração adicionados/atualizados para a funcionalidade
- [ ] Isolamento entre organizações verificado (`tenantDb()`, testes de isolamento)
- [ ] Autorização verificada (`requireAuth()`, `requireRole()`, sem papel/organização vindo do client)
- [ ] Nenhum dado pessoal (CPF/CNPJ, e-mail, conteúdo de documentos, tokens) em logs ou Sentry
- [ ] `.env.example` atualizado quando nova variável de ambiente for adicionada
- [ ] `.notes/` atualizado (decisões em `000-decisoes-tecnicas.md`, arquivo da tarefa e `todo.md`)
- [ ] Documentação (`README.md`/`AGENTS.md`/`PRD.md`) atualizada quando aplicável
- [ ] PR segue o template de `.github/pull_request_template.md`

## Notas

Informações adicionais, riscos, decisões pendentes ou links relevantes.
