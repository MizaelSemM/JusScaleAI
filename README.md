# JusScale AI

Plataforma SaaS de gestão e automação jurídica com IA para advogados autônomos e pequenos escritórios. O `PRD.md` é a fonte de verdade do planejamento.

## Stack

- **App:** Next.js 16 (App Router), React 19, TypeScript
- **UI:** Tailwind CSS 4, shadcn/ui, lucide-react
- **Banco:** PostgreSQL (Supabase) + Prisma 7
- **Validação:** Zod 4
- **Auth:** Better Auth
- **Testes:** Vitest (unitários e integração) + Playwright (e2e)
- **Qualidade:** ESLint + Prettier

## Estrutura

```text
app/            rotas e telas; grupos (auth)/, (app)/, (marketing)/ e coleta/[token]/ pública
components/     UI compartilhada — ui/ (shadcn), brand, nav, layout
lib/            infra e utilitários puros — schemas/, storage/, ai/
server/         regras de negócio — services/ por domínio
prisma/         schema, migrations e seed
tests/          testes unitários (unit/) e de integração (integration/)
e2e/            testes Playwright
.notes/         planejamento, decisões, tarefas e backlog
.github/        workflows de CI
AGENTS.md       regras para agentes e contribuidores
PRD.md          fonte de verdade do produto
```

## Scripts

| Script                  | Descrição                                      |
| ----------------------- | ---------------------------------------------- |
| `npm run dev`           | Inicia o servidor de desenvolvimento           |
| `npm run build`         | Gera a build de produção                       |
| `npm run start`         | Inicia o servidor de produção                  |
| `npm run lint`          | Executa o ESLint                               |
| `npm run typecheck`     | Gera tipos do Next (`next typegen`) e checa TS |
| `npm run format`        | Formata os arquivos com Prettier               |
| `npm run format:check`  | Verifica a formatação com Prettier             |
| `npm run test`          | Executa os testes unitários com Vitest         |
| `npm run test:watch`    | Executa o Vitest em modo watch                 |
| `npm run test:coverage` | Executa os testes com relatório de cobertura   |
| `npm run e2e`           | Executa os testes end-to-end com Playwright    |
