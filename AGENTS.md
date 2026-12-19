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
