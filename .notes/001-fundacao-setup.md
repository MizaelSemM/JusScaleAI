# 001 · Fundação — setup

**Status:** ⏳ Em andamento (Parte A concluída em 19/12/2026)
**Requisitos:** RF-01…05, RNF-01…04, RNF-08 (seção 16, Fase 1)
**Prioridade:** P0 · **Depende de:** — · **Bloqueia:** 002, 003

## O que fazer

### Parte A — Scaffold

- [x] Inicializar Next.js 16 (App Router, TypeScript, Tailwind 4, ESLint) na raiz, sem `src/`
- [x] Configurar Prettier e scripts npm (`dev`, `build`, `start`, `lint`, `typecheck`, `format`, `format:check`, `test`, `test:watch`, `test:coverage`, `e2e`)
- [x] Instalar e configurar Vitest e Playwright com teste de exemplo em cada
- [x] Inicializar shadcn/ui e adicionar `button`, `input`, `label` e `card`
- [x] Criar pastas vazias da seção 11.2 com `.gitkeep` e `README.md` (stack, estrutura e scripts)

### Parte B — Pendente

- [ ] Demais itens da Fase 1 ainda não iniciados (ex.: `lib/env.ts`, Prisma/Postgres, CI, Sentry e preview)

## Testes automatizados

- [x] Teste unitário de exemplo com Vitest (`tests/unit/utils.test.ts`)
- [x] Teste E2E de exemplo com Playwright (`e2e/home.spec.ts`)

**✅ Critério de aceite (Parte A):** `format:check`, `lint`, `typecheck`, `test` e `build` passam.

---

## 📝 Registro (19/12/2026 — Parte A concluída)

- Scaffold Next.js 16.5.3 (App Router, React 19.3.1, TypeScript, Tailwind CSS 4.3.3, ESLint 10) criado na raiz com alias `@/*`.
- Prettier configurado com `.prettierrc.json` e `.prettierignore`; ESLint integrado ao `eslint-config-prettier`.
- Scripts npm adicionados ao `package.json`, incluindo `typecheck` com `next typegen && tsc --noEmit`.
- Vitest 5.1.2 + `@vitest/coverage-v8` configurados em `vitest.config.ts`; teste de exemplo testa `cn` em `lib/utils.ts`.
- Playwright 1.66.1 configurado em `playwright.config.ts` (projeto Chromium); teste de exemplo em `e2e/home.spec.ts`.
- shadcn/ui inicializado (`components.json`, `radix-nova`) com `components/ui/{button,input,label,card}.tsx` e `lib/utils.ts`.
- Pastas da seção 11.2 criadas com `.gitkeep` (grupos de rota, componentes, subpastas de `lib/` e `server/services/`, `prisma/migrations`, `tests/integration`, `.github/workflows`).
- `README.md` atualizado com stack, estrutura e scripts; decisões registradas em `.notes/000-decisoes-tecnicas.md`.
- Página inicial mínima (`app/page.tsx`) exibe apenas o título "JusScale AI", sem funcionalidade de produto.
