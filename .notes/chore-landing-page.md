# Chore · Landing page e animações

**Status:** ✅ Concluída em 24/12/2026
**Escopo:** `(marketing)` — apresentação do produto, sem novas funcionalidades de backend (seções 5 e 7 do PRD)

## O que foi feito

- [x] Substituir o placeholder `app/page.tsx` pela landing page em `app/(marketing)/page.tsx`, com rotas `/`, `#fluxo`, `#modulos`, `#privacidade` e atalhos para `/login` e `/cadastro`.
- [x] Conteúdo em pt-BR alinhado ao PRD: fluxo principal em 5 passos, módulos disponíveis (Coleta Inteligente e CRM Jurídico), próximas fases de IA e princípios de sigilo/LGPD/revisão profissional.
- [x] Animação de entrada dos títulos do hero: três linhas mascaradas com `@keyframes lineRise` e atraso escalonado, seguidas de filete desenhado, texto e prévia de coleta.
- [x] Animações de scroll: títulos de seção com revelação mascarada, itens do fluxo/modules/privacidade com escalonamento, barra de progresso de leitura e linha da prévia ligada a `--scroll-progress`.
- [x] Respeitar `prefers-reduced-motion` e funcionar sem JavaScript (conteúdo visível por padrão; `motion-ready` adicionado apenas no cliente com movimento permitido).
- [x] Atualizar `e2e/home.spec.ts` para cobrir título, atalhos, revelação no scroll e progresso.

## Arquivos-chave

- `app/(marketing)/page.tsx`, `app/(marketing)/layout.tsx`, `app/(marketing)/landing.module.css`
- `components/motion/scroll-motion.tsx`
- `app/globals.css` (regras progressivas `[data-reveal]` e `[data-scroll-progress]`)
- `e2e/home.spec.ts`

## Verificação

- `lint`, `test` (48 arquivos / 388 testes) e `build` (compilação Turbopack) passando.
- `e2e/home.spec.ts`: 2 testes passando contra `next dev`.
- Inspeção visual em desktop (1440×900) e mobile (390×844) e checagem de animações/reduced motion via Playwright.
- **Pendência pré-existente (fora desta tarefa):** `tests/helpers/e2e-global-teardown.ts` (untracked, trabalho em andamento) importa `./e2e-db`, que ainda não existe; isso faz `typecheck`, `format:check` (por `playwright.config.ts`) e a etapa final de TypeScript do `build` falharem no estado atual da árvore. Nenhum arquivo desse trabalho em andamento foi alterado.

---

## 📝 Registro (24/12/2026)

- Decisões de animação e identidade visual registradas em `.notes/000-decisoes-tecnicas.md`.
- Nenhuma dependência nova adicionada.
