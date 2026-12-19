# Decisões técnicas — JusScale AI

Log append-only de decisões técnicas. Nunca apagar linhas; revisões são registradas como "revisto em DD/MM/AAAA".

## 19/12/2026 — Tarefa 001, parte A (scaffold)

- **Next.js 16.5.3** via `create-next-app` (App Router, TypeScript, Tailwind CSS 4, ESLint), na raiz e sem pasta `src`, conforme seção 11.2 do PRD.
- **Prettier** com `eslint-config-prettier` no ESLint. `PRD.md` fica no `.prettierignore` para preservar a fonte de verdade sem reformatação.
- **`@types/node` atualizado para `^24`**: o Vitest 5 exige `@types/node` `^22.0.0 || >=24.0.0`.
- **Vitest 5** com cobertura V8 e alias `@` apontando para a raiz. Teste de exemplo em `tests/unit/utils.test.ts`.
- **Playwright 1.66** com Chromium e `webServer` apontando para `npm run dev`; `reuseExistingServer: true` evita ler `process.env` na configuração. Teste de exemplo em `e2e/home.spec.ts`.
- **shadcn/ui** inicializado com preset `radix-nova` (Radix + estilo Nova); componentes adicionados: `button`, `input`, `label` e `card`.
- **Pastas vazias da seção 11.2** criadas com `.gitkeep`; `.notes/` recebe os arquivos de planejamento.
- Decisões de produto da seção 17 do PRD (D-01 a D-13) permanecem pendentes.
