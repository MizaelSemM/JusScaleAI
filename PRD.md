# PRD — JusScale AI

**Versão:** 0.1 (rascunho para validação) · **Status:** proposta de MVP — decisões de produto ainda precisam ser validadas com advogados
**Origem:** `jusscale-ai-plano-desenvolvimento.md` · **Molde técnico e de processo:** Tervian

> Este arquivo mora na raiz do repositório (`PRD.md`) e é a **fonte** do planejamento.
> Fluxo: `PRD.md` → `.notes/000-decisoes-tecnicas.md` → `.notes/001…0NN-*.md` (uma tarefa/módulo por arquivo) → `.notes/todo.md` (quadro).
> Cada requisito abaixo tem um ID (`RF-xx`, `RNF-xx`) que as tarefas do `.notes/` citam em **Requisitos:**.

---

## Sumário

1. Visão e problema
2. Público e validação
3. Norte e métricas
4. Princípios de produto
5. Escopo (MVP, pós-MVP, fora)
6. Fluxo principal
7. Requisitos funcionais
8. Requisitos não funcionais
9. Modelo de dados e multi-tenancy
10. Stack
11. Arquitetura e organização de pastas
12. Segurança, privacidade e LGPD
13. Fluxos técnicos (Coleta, Documentos IA, Análise IA)
14. Testes e CI
15. Processo de trabalho e `.notes/`
16. Roadmap: fases, tarefas e critérios de pronto
17. Decisões pendentes
18. Riscos
19. Glossário

---

## 1. Visão e problema

**JusScale AI** é uma plataforma SaaS de gestão e automação jurídica com IA, inicialmente voltada a **advogados autônomos e pequenos escritórios**.

**Problema:** a rotina operacional (pedir dados e documentos ao cliente, organizar atendimentos, redigir minutas, ler documentos) é manual, dispersa em WhatsApp/e-mail/pastas e gera retrabalho e perda de informação.

**Proposta:** centralizar, em um único ambiente, coleta de dados e documentos, CRM jurídico, criação assistida de minutas, análise de documentos e um assistente com contexto autorizado.

**A plataforma não substitui o advogado.** A IA produz rascunhos e análises para revisão e aprovação profissional; nunca é apresentada como garantia de correção jurídica.

## 2. Público e validação

**Hipótese:** pequenos escritórios e advogados autônomos de diferentes áreas. Não assumir que todas as áreas têm as mesmas rotinas.

**Perguntas de validação**

- Quais tarefas operacionais mais consomem tempo?
- Como o escritório pede e recebe dados e documentos dos clientes?
- Como organiza clientes e atendimentos?
- Quais documentos produz com mais frequência?
- Quais ferramentas já usa?
- Onde há erro, retrabalho ou perda de informação?
- Qual problema justificaria pagar uma assinatura?

**Estratégia:** entrevistar **pelo menos 10 profissionais** antes de congelar o escopo; buscar padrões de problema, não elogios à ideia; validar um protótipo de coleta + CRM + documentos com escritórios-piloto.

**Personas iniciais (a confirmar)**

| Persona | Contexto | Dor principal |
|---|---|---|
| Advogado(a) autônomo(a) | Atende sozinho, usa WhatsApp e pastas | Cobrar documentos e dados do cliente repetidamente |
| Sócio de escritório pequeno | 2–5 pessoas, sem sistema padronizado | Informação espalhada, sem histórico por cliente |
| Cliente final (usuário externo) | Recebe um link, não cria conta | Quer enviar dados/documentos de forma simples e segura |

## 3. Norte e métricas

**Norte do MVP:** um advogado consegue **cadastrar cliente → criar atendimento → gerar link de coleta → receber dados e documentos → ver tudo organizado no CRM**, com segurança.

| Métrica | Como medir | Meta inicial (a calibrar no piloto) |
|---|---|---|
| Ativação | Escritórios que concluem o fluxo principal em até 7 dias do cadastro | A definir |
| Taxa de conclusão de coleta | Links `SUBMITTED` ÷ links `PUBLISHED` | A definir |
| Tempo até primeira coleta | Cadastro → primeiro link gerado | A definir |
| Uso recorrente | Escritórios com ≥1 coleta por semana | A definir |
| Valor percebido | Entrevistas com pilotos (qualitativo) | ≥ N pilotos dispostos a pagar |

> Eventos de analytics (PostHog) nunca carregam conteúdo de documentos nem dados pessoais — apenas eventos de produto (RNF-09).

## 4. Princípios de produto

1. Resolver problemas reais de escritórios pequenos antes de ampliar o escopo.
2. Fluxos simples, rápidos e fáceis de aprender.
3. Dados de cada escritório **isolados** (multi-tenant desde o dia 1).
4. Privacidade, sigilo profissional e LGPD como requisitos de fundação.
5. **Sem integração com a API do WhatsApp**: o sistema gera o link e oferece "copiar"; o advogado compartilha manualmente.
6. Não automatizar decisões jurídicas nem apresentar saída de IA como juridicamente garantida.
7. Em dúvida entre duas opções, escolher a mais simples e registrar em `000-decisoes-tecnicas.md`.

## 5. Escopo

### 5.1. MVP (por prioridade de módulo)

| # | Módulo | Objetivo |
|---|---|---|
| 1 | Coleta Inteligente | Reduzir a troca manual de informações e documentos |
| 2 | CRM Jurídico | Organizar clientes e atendimentos |
| 3 | Documentos IA | Preparar minutas com auxílio de IA |
| 4 | Análise IA | Extrair e resumir informações de documentos |
| 5 | Assistente Jurídico IA | Apoiar o profissional com contexto e fontes autorizadas |

> Ordem de **construção**: Fundação → CRM → Coleta → *marco de validação* → Documentos IA → Análise IA → Assistente → Endurecimento/piloto (ver seção 16). A ordem das fases 5–7 pode mudar conforme o aprendido nos pilotos.

### 5.2. Pós-MVP

- **Agenda Jurídica:** calendário, tarefas, lembretes, prazos (prazos processuais exigem conferência profissional; não depender só de cálculo automático).
- **Financeiro:** honorários, recebimentos, despesas, cobranças.
- **Gestão de equipe:** convites, papéis avançados, administração do escritório.

### 5.3. Fora do escopo do MVP

Integração com API do WhatsApp · app mobile nativo · integração com tribunais · protocolo automático de processos · assinatura eletrônica própria · financeiro completo · agenda avançada · gestão avançada de equipe · treinamento de modelo de IA próprio.

**Regra de escopo:** não adicionar funcionalidade fora das seções 5.1 e 7. O que está em 5.3 fica de fora.

## 6. Fluxo principal

1. Advogado cadastra um cliente ou inicia um atendimento.
2. Cria uma coleta (formulário existente, modelo ou personalizado).
3. O sistema gera um **link público individual**.
4. Advogado copia o link e compartilha manualmente (WhatsApp, e-mail etc.).
5. Cliente abre a página pública, preenche e envia documentos.
6. O sistema valida e organiza as respostas.
7. Informações ficam vinculadas ao cliente e ao atendimento.
8. Advogado revisa os dados e os usa para preparar documentos.
9. A IA pode ajudar a criar uma minuta.
10. Advogado revisa, edita e aprova.

## 7. Requisitos funcionais

**Prioridade:** P0 = necessário para o primeiro produto utilizável (Fases 1–4 + 8) · P1 = Documentos IA e Análise IA · P2 = Assistente IA e itens pós-validação.

### 7.1. Conta, organização e acesso (Fase 1)

| ID | Requisito | Prio |
|---|---|---|
| RF-01 | Cadastro, login, logout e redefinição de senha (e-mail/senha) | P0 |
| RF-02 | Ao cadastrar, criar a **Organização** (escritório) e a **Membership** do usuário com papel | P0 |
| RF-03 | A organização ativa é obtida e o vínculo do usuário validado **no servidor** em toda página/ação; nunca vem do client | P0 |
| RF-04 | Papéis (RBAC) mínimos: `OWNER`, `ADMIN`, `MEMBER`; verificação de papel no servidor | P0 |
| RF-05 | Painel inicial com estado vazio e atalhos para o fluxo principal | P0 |
| RF-06 | Configurações básicas do escritório (nome, dados de contato exibidos na coleta pública) | P1 |

### 7.2. CRM Jurídico (Fase 2)

| ID | Requisito | Prio |
|---|---|---|
| RF-10 | Cadastro e edição de cliente **PF e PJ**: nome/razão social, CPF/CNPJ, telefone, e-mail, endereço (só o necessário) | P0 |
| RF-11 | Listagem de clientes com busca e filtros | P0 |
| RF-12 | Página individual do cliente (dados, atendimentos, coletas, documentos, histórico) | P0 |
| RF-13 | Cadastro/edição de **atendimentos** (assunto/caso interno, não necessariamente processo judicial); um cliente tem vários | P0 |
| RF-14 | Status do atendimento e usuário responsável (conforme permissão) | P0 |
| RF-15 | Histórico de atividades e observações por cliente/atendimento | P0 |
| RF-16 | Validação de CPF/CNPJ, telefone e e-mail com schemas Zod compartilhados | P0 |
| RF-17 | Arquivar (soft-delete) cliente/atendimento, respeitando política de retenção | P1 |

### 7.3. Coleta Inteligente (Fases 3 e 4)

| ID | Requisito | Prio |
|---|---|---|
| RF-20 | Criar formulário personalizado e a partir de **modelos** | P0 |
| RF-21 | Campos: texto, número, data, seleção e upload; obrigatoriedade; reordenar e editar | P0 |
| RF-22 | Gerar **link individual** com token aleatório de alta entropia, armazenado como **hash** quando viável | P0 |
| RF-23 | Definir validade; **revogar** ou expirar o link | P0 |
| RF-24 | Ação "copiar link" para compartilhamento manual (sem integração WhatsApp) | P0 |
| RF-25 | Página pública `/coleta/[token]` que valida o token no servidor e funciona **sem conta** | P0 |
| RF-26 | Exibir aviso de privacidade e finalidade antes do preenchimento | P0 |
| RF-27 | Receber respostas e **revalidar tudo no servidor** com Zod | P0 |
| RF-28 | Upload de arquivos em **armazenamento privado**, validando tamanho, extensão e tipo real | P0 |
| RF-29 | Status da coleta: `DRAFT`, `PUBLISHED`, `STARTED`, `SUBMITTED`, `EXPIRED`, `REVOKED` | P0 |
| RF-30 | Vincular a resposta ao cliente e ao atendimento corretos | P0 |
| RF-31 | Exibir respostas e arquivos recebidos no CRM; download por **URL temporária** | P0 |
| RF-32 | Rate limit e proteção contra abuso na rota pública | P0 |
| RF-33 | Definir (decisão pendente) se o link aceita uma ou várias submissões e se permite salvar e retomar | P1 |

### 7.4. Documentos IA (Fase 5)

| ID | Requisito | Prio |
|---|---|---|
| RF-40 | Biblioteca de modelos de documento, incluindo modelos próprios do escritório | P1 |
| RF-41 | Campos dinâmicos nos modelos (ex.: `{{nome_cliente}}`) | P1 |
| RF-42 | Selecionar cliente e atendimento e pré-preencher campos com dados cadastrados/coletados | P1 |
| RF-43 | Enviar instruções e contexto ao provedor de IA por meio de **adaptador** (provedor substituível) | P1 |
| RF-44 | Gerar **minuta estruturada** e abri-la em editor de revisão | P1 |
| RF-45 | Salvar **versões** do documento | P1 |
| RF-46 | Exportar em **PDF e DOCX** | P1 |
| RF-47 | Associar o documento ao cliente e ao atendimento | P1 |
| RF-48 | Exibir, de forma visível, o aviso de que a minuta exige revisão profissional | P1 |

### 7.5. Análise IA (Fase 6)

| ID | Requisito | Prio |
|---|---|---|
| RF-50 | Upload de PDF e DOCX com limites definidos | P1 |
| RF-51 | Extração de texto e OCR para digitalizados, quando necessário | P1 |
| RF-52 | Processamento **assíncrono** com `AIJob`: status, retry, idempotência e tratamento de falhas | P1 |
| RF-53 | Resumo estruturado e extração de nomes, datas, valores, obrigações e campos configurados | P1 |
| RF-54 | Identificar campos ausentes e inconsistências aparentes | P1 |
| RF-55 | Comparação de versões e perguntas/respostas sobre o conteúdo, com **referência aos trechos de origem** | P1 |

### 7.6. Assistente Jurídico IA (Fase 7)

| ID | Requisito | Prio |
|---|---|---|
| RF-60 | Chat com histórico de conversas (`AIConversation`/`AIMessage`) | P2 |
| RF-61 | Contexto por cliente ou atendimento, consultando **somente documentos autorizados** da organização | P2 |
| RF-62 | Respostas com fontes verificáveis quando envolverem legislação ou jurisprudência | P2 |
| RF-63 | Limites de uso e registro de custos por organização | P2 |
| RF-64 | Qualquer ação operacional exige autorização e **confirmação** do usuário | P2 |
| RF-65 | (Evolução) RAG/busca vetorial, apenas com necessidade comprovada | P2 |

### 7.7. Transversais

| ID | Requisito | Prio |
|---|---|---|
| RF-70 | `AuditLog` para ações sensíveis (criar/revogar link, baixar arquivo, exportar documento, alterar papel) | P0 |
| RF-71 | Política de retenção e exclusão de dados por organização (LGPD) | P0 |
| RF-72 | E-mails transacionais (redefinição de senha, avisos) via Resend | P0 |
| RF-73 | Registro de uso de IA (modelo, status, consumo estimado, erros, organização) sem guardar conteúdo sensível desnecessário | P1 |

## 8. Requisitos não funcionais

| ID | Requisito |
|---|---|
| RNF-01 | **Isolamento multi-tenant**: todo dado de escritório carrega `organization_id`; nenhuma consulta/mutação sem escopo da organização |
| RNF-02 | Toda entrada externa (form, action, rota pública, CSV/arquivo) é validada no servidor com Zod em `lib/schemas/` |
| RNF-03 | Autorização verificada no servidor em **toda** operação; papel e `organizationId` nunca vêm do client |
| RNF-04 | Sessões por cookie seguro HTTP-only; JWT só com necessidade concreta |
| RNF-05 | Rate limit em login, formulários públicos, uploads e endpoints de IA |
| RNF-06 | Arquivos em bucket **privado**; download só por URL temporária |
| RNF-07 | Tarefas longas (OCR, análise) nunca dependem de uma única requisição web aberta |
| RNF-08 | Variáveis de ambiente validadas por Zod (`lib/env.ts`); nunca `process.env` direto; falha rápida no boot |
| RNF-09 | Observabilidade (Sentry/PostHog) sem conteúdo de documentos nem dados pessoais |
| RNF-10 | Todas as telas têm estados de carregamento, vazio e erro |
| RNF-11 | Backups e procedimento de recuperação testados antes do piloto |
| RNF-12 | Dados hospedados em região adequada (Supabase, São Paulo) e provedores de IA avaliados quanto a retenção e treinamento com dados enviados |
| RNF-13 | Interface em português (pt-BR); datas, moedas e fuso no padrão brasileiro |

## 9. Modelo de dados e multi-tenancy

Multi-tenant: vários escritórios na mesma aplicação, dados isolados por `organization_id`.

### 9.1. Entidades iniciais

| Entidade | Responsabilidade |
|---|---|
| `User` | Usuário da plataforma (Better Auth) |
| `Organization` | Escritório |
| `Membership` | Vínculo usuário ↔ organização, com papel |
| `Client` | Cliente da organização (PF/PJ) |
| `Case` | Atendimento/assunto jurídico |
| `CaseActivity` | Histórico e observações *(sugestão para RF-15)* |
| `IntakeForm` | Modelo de formulário |
| `IntakeField` | Campos do formulário |
| `IntakeLink` | Link de coleta: hash do token, validade, status *(sugestão para separar formulário de convite)* |
| `IntakeSubmission` | Resposta enviada pelo cliente |
| `Document` | Documento armazenado (versões) |
| `DocumentTemplate` | Modelo de documento |
| `AIJob` | Tarefa de IA assíncrona |
| `AIConversation` / `AIMessage` | Conversas do assistente |
| `AuditLog` | Registro de ações importantes |

**Futuras:** `Task`, `CalendarEvent`, `FinancialEntry`, `Payment`, `TeamInvitation`, `Notification`.

### 9.2. Regras de multi-tenancy (herdadas do Tervian)

- `tenantDb()` — extensão `$extends` do Prisma que **injeta e filtra `organization_id` automaticamente** por request, via `AsyncLocalStorage` (`lib/tenant-prisma.ts` + `lib/tenant-context.ts`).
- `prismaBase` é reservado ao sistema (onboarding, auth, scripts, tokens públicos).
- **SQL cru bloqueado no lint.**
- **Teste estrutural do schema** no CI: model novo sem `organization_id` (fora da lista de exceções: `User`, `Organization`, etc.) quebra a suíte.
- **Testes de isolamento** tentando acessar dados de outra organização, escritos junto com a fundação.
- A rota pública `/coleta/[token]` usa `prismaBase` de forma **restrita**: resolve o token (hash) → obtém a organização → entra em contexto de tenant antes de qualquer outra leitura/escrita.
- RLS no PostgreSQL como camada adicional **depois** de definir e testar a estratégia de conexão (decisão pendente, ver seção 17).

## 10. Stack

Mesma base do Tervian (conferir/fixar as versões exatas no scaffold):

| Camada | Tecnologia |
|---|---|
| App | Next.js 16 (App Router) + React 19 + TypeScript 5, **Server Components por padrão** |
| UI | Tailwind CSS 4 + shadcn/ui, lucide-react, sonner, next-themes |
| Formulários/cliente | React Hook Form; TanStack Query apenas onde o cache no cliente agregar valor; `@dnd-kit` (reordenar campos do formulário) |
| Banco | PostgreSQL (Supabase, São Paulo) + Prisma 7 + `@prisma/adapter-pg`/`pg` |
| Validação | Zod 4 em schemas compartilhados (`lib/schemas/`) |
| Auth | Better Auth (e-mail/senha, scrypt, reset) + Prisma Adapter |
| Arquivos | Supabase Storage (buckets privados + URLs temporárias) |
| E-mail | Resend |
| Observabilidade | Sentry (`@sentry/nextjs`) + PostHog (`posthog-js`) |
| IA | Provedor via API, atrás de **adaptador** (`lib/ai/`); escolha após comparar qualidade, preço, privacidade e termos |
| Documentos | Bibliotecas de extração PDF/DOCX, OCR e geração PDF/DOCX (a escolher na tarefa correspondente) |
| Testes | Vitest (unit + integração com **banco real**) + Playwright (e2e) |
| Qualidade | ESLint + Prettier, `next typegen` no typecheck |
| Deploy | Vercel (funções em `gru1`) + CI GitHub Actions com Postgres efêmero |
| Ferramentas | `tsx`, `dotenv`, `class-variance-authority`, `cn` |

**Sem backend Node separado no MVP**: Next.js full-stack com serviços organizados em módulos.

**Pendente (decisão 000):** mecanismo de processamento assíncrono (fila/worker) compatível com Vercel para OCR e análise (RNF-07).

## 11. Arquitetura e organização de pastas

### 11.1. Camadas

```
app/             só orquestra: páginas (Server Components) + actions.ts coladas na rota
server/services/ regras de negócio (reutilizadas por actions, seed e testes)
lib/             infra e utilitários puros
lib/schemas/     Zod: valida TODA entrada (form, action, rota pública, upload)
```

```
Navegador
   └─> Next.js App Router
         ├─> Server Components / Client Components
         ├─> Server Actions (mutações internas)
         └─> Route Handlers (rota pública, callbacks, webhooks)
                 └─> requireAuth()/requireRole() + withSession/withAdmin
                       ├─> Validação Zod
                       ├─> Serviços de domínio (server/services)
                       ├─> tenantDb() (Prisma com escopo de organização)
                       ├─> Adaptador de IA
                       └─> Serviço de armazenamento
                             └─> PostgreSQL · Storage · Provedor de IA · Resend
```

### 11.2. Pastas (molde do Tervian)

```
app/            rotas e telas — grupos (auth)/, (app)/, (marketing)/ ; coleta/[token]/ pública
components/     UI compartilhada — ui/ (shadcn), brand, nav, layout
lib/            env.ts (Zod), prisma.ts, tenant-prisma.ts, tenant-context.ts,
                session.ts, access.ts, schemas/, storage/, ai/ (adaptador), tokens, phone,
                cpf-cnpj, timezone, analytics, sentry
server/         services/ (clients, cases, intake, documents, analysis, ai, audit...),
                errors.ts, signup.ts
prisma/         schema.prisma, migrations/, seed.ts
tests/          unit/ + integration/ (contra banco real)
e2e/            Playwright
.notes/         planejamento, decisões, backlog e registro
.github/        workflows CI, dependabot, pull_request_template.md
proxy.ts        checagem otimista de cookie (Next 16)
instrumentation*.ts   Sentry/PostHog
AGENTS.md       regras para agentes/contribuidores
```

### 11.3. Princípios de arquitetura

- **Camadas claras:** `app/` orquestra; `server/services/` concentra regra de negócio; `lib/` é infra; nada de regra de negócio em componente de UI.
- **Auth em duas camadas:** `proxy.ts` só olha cookie; a validação real ocorre em toda página/action com `requireAuth()` / `requireRole()` + `withSession`/`withAdmin`, que abrem o contexto de tenant. **Papel e `organizationId` nunca vêm do client.**
- **Env validado por Zod** (`lib/env.ts`) — nunca `process.env` direto.
- **Server Actions + transações** para escrita (ex.: criar atendimento + atividade + auditoria de forma atômica).
- **Migrations determinísticas:** `db:migrate` = `migrate dev --create-only` + `deploy` (o pooler do Supabase não suporta shadow database).
- **Adaptador de IA:** interface única; provedor trocável sem reescrever módulos; provedor simulado (mock) nos testes.
- **Módulos coesos:** cada domínio concentra schemas, serviço e testes; evitar arquivos gigantes.

## 12. Segurança, privacidade e LGPD

Segurança é fundação, não etapa final.

- Isolamento entre organizações (seção 9.2) com testes no CI.
- RBAC e autorização no servidor em toda operação.
- Sessões seguras; proteção CSRF pelos mecanismos da stack.
- **Tokens de coleta:** aleatórios, alta entropia, armazenados como hash, com validade e revogáveis; não expor IDs internos; sem consulta de respostas por terceiros.
- **Arquivos:** buckets privados, URLs temporárias, validação de tamanho/extensão/**tipo real** (magic bytes).
- Rate limit em login, rota pública, upload e IA.
- `AuditLog` para ações sensíveis.
- **LGPD:** finalidade definida e aviso exibido na coleta; coletar só o necessário; política de retenção e exclusão; backups e recuperação.
- **Provedores de IA:** avaliar termos, retenção e uso de dados para treinamento **antes** de enviar documentos ou dados pessoais; enviar só o necessário a cada processamento.
- **Analytics:** nenhum conteúdo sensível em PostHog/Sentry.
- Sigilo profissional: o produto não promete conformidade jurídica; o texto de interface deixa claro o papel de revisão do advogado.

## 13. Fluxos técnicos

### 13.1. Coleta Inteligente

1. Usuário autenticado cria o formulário → servidor valida (Zod) → salva vinculado à organização.
2. Servidor gera token de alta entropia; guarda o **hash**; exibe o link completo uma única vez/copiável.
3. `/coleta/[token]` valida o token (hash, validade, status) no servidor e entra em contexto de tenant.
4. Cliente preenche; servidor **revalida** todas as respostas.
5. Arquivos vão para storage privado após validação de tamanho, extensão e tipo real.
6. Respostas e metadados são salvos em transação; a submissão é vinculada a cliente e atendimento.
7. Painel interno atualiza o status.

**Estados:** `DRAFT` → `PUBLISHED` → `STARTED` → `SUBMITTED`; lateral: `EXPIRED`, `REVOKED`.

### 13.2. Documentos IA

```
Dados do cliente/atendimento → Modelo → Campos dinâmicos + instruções
→ Validação → Adaptador de IA → Minuta estruturada
→ Revisão/edição pelo advogado → Versão aprovada → Exportação PDF/DOCX
```

Registrar modelo usado, status, consumo estimado, erros e organização — sem guardar conteúdo sensível desnecessariamente.

### 13.3. Análise IA

Receber arquivo → validar → bucket privado → criar `AIJob` → extrair texto/OCR → dividir conteúdo → análise estruturada → salvar resultado com referência a trechos → exibir status e resultado. Com **retry, idempotência e tratamento de falhas**.

## 14. Testes e CI

**Vitest (unit + integração com banco real)**
- Schemas Zod · regras de negócio e serviços · permissões · geração/validação/expiração de tokens · tratamento de erros · adaptador de IA (provedor simulado).
- **Testes de isolamento entre organizações** e **teste estrutural do schema** (model sem `organization_id`).

**Playwright (E2E essenciais)**
- Cadastro, login, logout · criação de organização · cadastro de cliente · criação de atendimento · criação e publicação de formulário · preenchimento público · upload permitido · visualização da resposta no CRM · geração e edição de minuta · tentativas de acesso não autorizado.

**CI (GitHub Actions, Postgres efêmero + migrations)**
Instalar → `format:check` → `lint` → `typecheck` → `test` → `build` → E2E conforme o ambiente permitir.

**Critério geral de pronto (toda tarefa):** funcionalidade implementada · validação no servidor · autorização e isolamento verificados · testes relevantes · estados de carregamento/vazio/erro · revisão manual no preview · documentação atualizada.

## 15. Processo de trabalho e `.notes/`

### 15.1. Processo (igual ao Tervian)

- Branch a partir do `master`/`main`: `NNN-slug` (tarefa) ou `chore/slug`. Sem push direto na branch principal.
- Antes do PR: `npm run format:check`, `lint`, `typecheck`, `test`, `build`.
- PR é o checkpoint revisável (`.github/pull_request_template.md`); CI roda tudo.
- `AGENTS.md` fixa convenções para agentes (fluxo de branches, regras de camada, consultar `node_modules/next/dist/docs/` antes de mexer no Next).
- Scripts npm: `dev`, `build`, `start`, `lint`, `typecheck`, `format`, `format:check`, `test`, `test:watch`, `test:coverage`, `e2e`, `db:migrate`, `db:deploy`, `db:seed`, `db:studio`.
- Ciclo: pegar a próxima tarefa do `todo.md` → abrir branch `NNN-slug` → implementar com testes → atualizar o arquivo da tarefa **e** o `todo.md` no mesmo PR → fechar o PR.

### 15.2. `.notes/` — sistema de planejamento versionado

```
.notes/
├── 000-decisoes-tecnicas.md   log de decisões (nunca apagar linha; "revisto em DD/MM")
├── 001-fundacao-setup.md
├── 002-… … 0NN-…              uma tarefa/módulo por arquivo (3 dígitos + slug)
├── todo.md                    quadro: Norte, Decisões fechadas, Em Progresso,
│                              Aguardando terceiros, Backlog (blocos), Concluído
├── chore-*.md                 assuntos transversais
└── lgpd-operacao.md           operação de LGPD (retenção, exclusão, incidentes)
```

**Template de cada tarefa**

```markdown
# 005 · Título da tarefa

**Status:** ⏳ Em andamento | ✅ Concluída em DD/MM/AAAA | ⏸️ Pausada
**Requisitos:** RF-xx, RF-yy (seções do PRD)
**Prioridade:** P0 · **Depende de:** 002, 003 · **Bloqueia:** 006, 007

## O que fazer
- [ ] item executável

## Testes automatizados
- [ ] testes obrigatórios no CI

**✅ Critério de aceite:** ...

---
## 📝 Registro (DD/MM/AAAA — concluída)
- O que foi implementado, arquivos-chave, nº de testes, achados e pendências
---
## 🔄 Atualização (DD/MM/AAAA)
- Correções e mudanças posteriores são **anexadas**, nunca reescritas
```

**Regras:** tarefa é checklist executável, não prosa · registro **append-only** · vínculo 1:1 entre branch `NNN-slug` e arquivo da tarefa · priorização P0/P1/P2 com escopo congelado e blocos temporais no `todo.md`.

## 16. Roadmap: fases, tarefas e critérios de pronto

Sem prazos fixos: o ritmo depende de disponibilidade, decisões de produto e aprendizado dos pilotos. Vale a **ordem** e o **critério de pronto**. Não iniciar uma fase antes de cumprir o "Pronto quando" da anterior.

| Fase | Tarefas em `.notes/` | Requisitos | Prio |
|---|---|---|---|
| 1 · Fundação | 001-fundacao-setup · 002-auth-multitenant | RF-01…05, RNF-01…04, RNF-08 | P0 |
| 2 · CRM Jurídico | 003-crm-clientes · 004-crm-atendimentos · 005-auditoria | RF-10…16, RF-70 | P0 |
| 3 · Coleta: formulários e links | 006-coleta-formularios · 007-coleta-link-publico | RF-20…26 | P0 |
| 4 · Coleta: respostas e segurança | 008-coleta-respostas-uploads · 009-coleta-e2e-seguranca | RF-27…33, RF-31, RF-32 | P0 |
| **Marco** | 010-validacao-pilotos (não é código) | — | P0 |
| 5 · Documentos IA | 011-documentos-modelos · 012-ia-adaptador · 013-documentos-geracao-edicao-export | RF-40…48, RF-73 | P1 |
| 6 · Análise IA | 014-analise-upload-extracao · 015-analise-jobs-assincronos · 016-analise-resumo-extracao | RF-50…55 | P1 |
| 7 · Assistente IA | 017-assistente-conversas · 018-assistente-contexto-fontes-limites | RF-60…64 | P2 |
| 8 · Endurecimento e piloto | 019-revisao-authz-isolamento · 020-lgpd-retencao · 021-observabilidade-backup · 022-piloto | RF-71, RNF-05, RNF-09, RNF-11 | P0 |

> Numeração e fatiamento são uma proposta inicial; ajustar ao abrir cada tarefa. Fatias novas viram novos arquivos numerados.

### Fase 1 · Fundação
**Objetivo:** base técnica e isolamento entre escritórios antes de qualquer funcionalidade.
1. Repositório GitHub e estrutura de pastas (seção 11).
2. `create-next-app` (App Router + TS + Tailwind) → ESLint/Prettier → Vitest + Playwright → Prisma 7 + adapter pg → Better Auth → shadcn/ui.
3. `lib/env.ts` (Zod) **primeiro**.
4. Supabase (Postgres + Storage) e Prisma; `db:migrate` determinístico.
5. Better Auth: cadastro, login, logout, reset.
6. `User`, `Organization`, `Membership` com papéis.
7. `tenant-context.ts` + `tenant-prisma.ts` + `requireAuth()/requireRole()` + testes de isolamento **antes** de qualquer feature.
8. `AGENTS.md`, `README.md`, `.github/` (CI + PR template), Sentry, deploy de preview na Vercel.

**✅ Pronto quando:** é possível cadastrar, entrar, criar organização e ver um painel vazio; há teste provando que um usuário **não acessa dados de outra organização**; o CI roda lint, testes e build com sucesso.

### Fase 2 · CRM Jurídico
**Objetivo:** cadastrar e organizar clientes e atendimentos.
`Client` (PF/PJ), `Case`, listagens com busca e filtros, página do cliente, status e responsável, histórico e observações, permissões por papel, `AuditLog`.

**✅ Pronto quando:** cadastra cliente, abre vários atendimentos, busca e filtra; testes de autorização e isolamento passam.

### Fase 3 · Coleta: formulários e links
**Objetivo:** o advogado cria o formulário e gera o link individual.
`IntakeForm`/`IntakeField` (texto, número, data, seleção, upload, obrigatoriedade, reordenação), formulários de modelo e personalizados, token de alta entropia (hash), validade e revogação, "copiar link", página pública `/coleta/[token]`.

**✅ Pronto quando:** cria formulário, gera e copia o link, o link abre a página correta; expirados/revogados são recusados; token testado em geração, validação e expiração.

### Fase 4 · Coleta: respostas, uploads e segurança
**Objetivo:** o cliente responde e o advogado recebe tudo organizado.
`IntakeSubmission`, validação Zod no servidor, uploads privados validados, aviso de privacidade, rate limit, status completos, vínculo a cliente/atendimento, exibição no CRM com URL temporária.

**✅ Pronto quando:** fluxo completo funciona (cliente → atendimento → formulário → link → resposta → CRM) e há **E2E** dele, incluindo upload permitido e tentativa de acesso não autorizado.

> **Marco de validação.** Fases 1–4 = primeiro produto utilizável. Testar com escritórios reais e **registrar o aprendido** (`010-validacao-pilotos.md`) antes das fases 5–7. A ordem delas pode mudar conforme as dores encontradas.

### Fase 5 · Documentos IA
**Objetivo:** gerar minutas a partir dos dados do cliente.
`DocumentTemplate` + biblioteca + campos dinâmicos; seleção de cliente/atendimento; adaptador de IA (`lib/ai/`) com registro de uso/erros; minuta estruturada em editor de revisão; versões; PDF e DOCX; aviso visível de revisão profissional.

**✅ Pronto quando:** a partir de um cliente com dados coletados, o advogado gera, edita, salva versões e exporta; testes do adaptador (provedor simulado) passam.

### Fase 6 · Análise IA
**Objetivo:** extrair e resumir informações de documentos enviados.
Upload PDF/DOCX com limites; extração e OCR; `AIJob` assíncrono (status, retry, idempotência, falhas); resumo e extração estruturada; campos ausentes/inconsistências; comparação de versões e Q&A com referência a trechos.

**✅ Pronto quando:** o usuário envia um documento, acompanha o status e recebe resumo e dados extraídos com referência aos trechos; falhas aparecem de forma clara e podem ser repetidas.

### Fase 7 · Assistente Jurídico IA
**Objetivo:** apoiar o profissional com contexto autorizado.
`AIConversation`/`AIMessage`; contexto por cliente/atendimento com documentos autorizados; fontes verificáveis para legislação/jurisprudência; limites de uso e custos; confirmação do usuário para ações operacionais.

**✅ Pronto quando:** responde apenas com dados da organização do usuário, mostra fontes, respeita limites e não executa ações sem confirmação.

### Fase 8 · Endurecimento e piloto
**Objetivo:** produto seguro e estável para uso real.
Revisar autorização e isolamento em todas as rotas/ações; completar E2E essenciais; revisar segurança, LGPD, retenção/exclusão; monitoramento, backups e recuperação; conferir limites, rate limit e custos de IA; rodar piloto.

**✅ Pronto quando:** sem falhas conhecidas de autorização, monitoramento ativo, backups testados e piloto com feedback documentado.

## 17. Decisões pendentes

Hipóteses de trabalho, **não** decisões confirmadas. Ao fechar cada uma, registrar em `.notes/000-decisoes-tecnicas.md` (data + decisão + justificativa; nunca apagar linha, usar "revisto em DD/MM").

| # | Decisão | Opções / observação |
|---|---|---|
| D-01 | Público inicial | Diferentes áreas **ou** foco em uma área jurídica |
| D-02 | Provedor de IA | Uma API inicial **ou** camada para alternar desde o começo (recomendado: adaptador) |
| D-03 | Estratégia de lançamento | MVP enxuto com poucos pilotos **ou** versão mais completa |
| D-04 | Coleta: uma ou várias respostas por link? | Impacta modelagem de `IntakeLink`/`IntakeSubmission` |
| D-05 | Cliente pode salvar e retomar o preenchimento? | Impacta estado `STARTED` e rascunhos |
| D-06 | Tipos e tamanhos de arquivo permitidos | Definir lista e limites |
| D-07 | Modelos de documento prioritários e revisão jurídica dos modelos iniciais | Quem valida e como |
| D-08 | Formatos de exportação indispensáveis | PDF e DOCX são o plano base |
| D-09 | Modelo de cobrança e limites de uso de IA | Define `RF-63` |
| D-10 | RLS no Postgres além do `tenantDb()` | Só após definir estratégia de conexão |
| D-11 | Mecanismo de processamento assíncrono (fila/worker) | Compatível com Vercel; RNF-07 |
| D-12 | Papéis iniciais (`OWNER`/`ADMIN`/`MEMBER`) e convites | Convites ficam pós-MVP (gestão de equipe) |
| D-13 | Armazenamento do token: só hash ou hash + prefixo exibível | Afeta UX de "copiar link" depois de criado |

## 18. Riscos

| Risco | Mitigação |
|---|---|
| Vazamento entre escritórios | `tenantDb()`, SQL cru bloqueado, teste estrutural do schema, testes de isolamento, RLS avaliada |
| Link de coleta adivinhado ou reutilizado | Alta entropia, hash, validade, revogação, rate limit |
| Upload malicioso | Validação de tipo real/tamanho, bucket privado, URLs temporárias |
| Dados sensíveis enviados a provedor de IA | Avaliar termos/retenção, enviar o mínimo, adaptador, registro sem conteúdo |
| Minuta tratada como garantia jurídica | Avisos visíveis, fluxo obrigatório de revisão e aprovação |
| Construir demais antes de validar | Marco de validação após a Fase 4; escopo congelado por bloco |
| Processos longos estourando limite de função | Processamento assíncrono com `AIJob`, retry e idempotência |
| Custos de IA fora de controle | Limites por organização, registro de consumo, revisão na Fase 8 |

## 19. Glossário

- **Organização / escritório:** tenant; dono dos dados.
- **Atendimento (`Case`):** assunto ou caso interno; não é necessariamente um processo judicial.
- **Coleta (intake):** formulário + link individual para o cliente enviar dados e documentos.
- **Minuta:** rascunho de documento gerado com auxílio de IA, sujeito a revisão profissional.
- **Adaptador de IA:** interface que isola o provedor de IA da lógica de negócio.
- **`tenantDb()`:** cliente Prisma com escopo automático de `organization_id` por request.
- **`prismaBase`:** cliente Prisma sem escopo, reservado ao sistema.
- **RAG:** recuperação de trechos relevantes de documentos autorizados antes de gerar a resposta.

---

## Diretriz final

O primeiro objetivo técnico **não** é construir toda a JusScale AI. É entregar um fluxo completo, seguro e útil:

**Cadastrar cliente → criar atendimento → gerar link de coleta → receber dados e documentos → organizar tudo no CRM.**

Depois que esse fluxo funcionar bem e for validado por escritórios reais, avançar para Documentos IA e Análise IA.
