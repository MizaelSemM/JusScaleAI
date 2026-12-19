# AGENTS.md — JusScale AI

- Este projeto é o JusScale AI. O `PRD.md` é a fonte de verdade. Não adicione funcionalidade fora do escopo das seções 5 e 7.
- Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, shadcn/ui, Prisma 7 + PostgreSQL (Supabase), Better Auth, Zod 4, Vitest, Playwright.
- Antes de mexer em qualquer API do Next.js, consulte `node_modules/next/dist/docs/` (a versão tem breaking changes). Não use `middleware.ts`; use `proxy.ts`.
- Camadas: `app/` só orquestra; regra de negócio em `server/services/`; infra em `lib/`; toda entrada validada com Zod em `lib/schemas/`.
- Nunca use `process.env` direto; use `lib/env.ts`.
- Multi-tenant: todo model de escritório tem `organization_id`. Use sempre `tenantDb()`; `prismaBase` só para sistema. Proibido SQL cru.
- Papel e `organizationId` nunca vêm do client.
- Fluxo: uma branch por tarefa (`NNN-slug`), sem push direto na principal. Antes de concluir: `npm run format:check`, `lint`, `typecheck`, `test` e `build` devem passar.
- Em dúvida entre duas opções, escolha a mais simples e registre em `.notes/000-decisoes-tecnicas.md`.
- Ao terminar uma tarefa, atualize o arquivo da tarefa em `.notes/` e o `todo.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
