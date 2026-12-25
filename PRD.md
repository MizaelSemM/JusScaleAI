# PRD — JusScale AI

**Versão:** 0.2 (rascunho para validação; incorpora `.notes/plano-de-acao.md` em 25/12/2026) · **Status:** proposta de MVP — decisões de produto ainda precisam ser validadas com advogados
**Origem:** `jusscale-ai-plano-desenvolvimento.md` · **Plano do próximo ciclo:** `.notes/plano-de-acao.md` (seção 16.1) · **Molde técnico e de processo:** Tervian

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
16. Roadmap: fases, tarefas e critérios de pronto (inclui 16.1 — plano do próximo ciclo)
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

**Próximo ciclo (incorporado em 25/12/2026):** em paralelo à Fase 0 do plano do próximo ciclo (seção 16.1), rodar uma rodada inicial com **3 a 5 advogados**, de preferência de áreas diferentes, antes de construir a Fase 3 (kit em Word): mostrar o link de coleta e um kit montado à mão com dados fictícios; perguntar como fazem hoje, quanto tempo leva e o que já pagam; pedir um compromisso concreto, como um teste com prazo ou uma proposta de preço. **Decisão:** se a maioria não quiser usar o kit no próximo cliente, revisar a Fase 3 antes de desenvolver. Essa rodada antecipa parte de `010-validacao-pilotos`; a meta de pelo menos 10 profissionais continua válida. Até o fim da Fase 1 (segurança/LGPD), validações e demonstrações usam somente dados fictícios.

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
| Conclusão do formulário (próximo ciclo) | Envios ÷ links abertos | A definir (medir linha de base primeiro) |
| Tempo de coleta (próximo ciclo) | Do link gerado à resposta recebida | A definir (medir linha de base primeiro) |
| Tempo até o kit (próximo ciclo) | Da resposta ao documento gerado | A definir (medir linha de base primeiro) |
| Edição manual (próximo ciclo) | Documentos que precisaram de correção de dados | A definir (medir linha de base primeiro) |

> A primeira medição de cada métrica serve de linha de base; as metas saem dela. O plano do próximo ciclo usa “Uso recorrente” como “escritórios que geram coleta toda semana” (equivalente à métrica já listada).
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

> Ordem de **construção** do roadmap longo: Fundação → CRM → Coleta → *marco de validação* → Documentos IA → Análise IA → Assistente → Endurecimento/piloto (ver seção 16). A ordem das fases 5–7 pode mudar conforme o aprendido nos pilotos. Para o **próximo ciclo**, vale a ordem e os critérios da seção 16.1 (Fases 0–5 do plano incorporado), com o recorte Word do kit de documentos como prioridade e a leitura assistida de documentos ao final.

### 5.2. Pós-MVP

- **Agenda Jurídica:** calendário, tarefas, lembretes, prazos (prazos processuais exigem conferência profissional; não depender só de cálculo automático).
- **Financeiro:** honorários, recebimentos, despesas, cobranças.
- **Gestão de equipe:** convites, papéis avançados, administração do escritório.

### 5.3. Fora do escopo do MVP

Integração com API do WhatsApp · app mobile nativo · integração com tribunais · protocolo automático de processos · assinatura eletrônica própria · financeiro completo · agenda avançada · gestão avançada de equipe · treinamento de modelo de IA próprio. Também ficam fora do próximo ciclo: processos e publicações e prazos e agenda.

### 5.4. Escopo do próximo ciclo (incorporado em 25/12/2026)

Entram como prioridade do próximo ciclo, detalhados e mapeados na seção 16.1:

- **Fase 0 — Destravar o uso:** erro por campo no formulário público; Painel com totais e itens recentes; bloqueio de publicação sem campos; fuso único; busca sem diferenciar acentos; máscara de telefone e aviso de nome repetido; confirmação antes de arquivar/revogar; acabamentos de usabilidade/auditoria; medição de tempos.
- **Fase 1 — Segurança e LGPD (antecipada):** testes de isolamento e upload; aviso de privacidade no formulário público com versão registrada na resposta; base legal por finalidade (revisão jurídica); retenção e exclusão; backup/restauração testado; fluxo público em celular real.
- **Fase 2 — Qualificação completa:** cadastro PF completo, PJ e representante, representante de menor/incapaz, dados do escritório/advogados, mapeamento campo → cadastro, conferência antes de gravar e modelos PF/PJ.
- **Fase 3 — Kit de documentos em Word:** três modelos (procuração, contrato de honorários e declaração de hipossuficiência, esta opcional por atendimento), dados do atendimento, geração em Word com formatação preservada, valor por extenso/numeração, bloqueio de documento incompleto e histórico de gerações. PDF, editor de modelos e IA de documentos ampla permanecem no roadmap longo (seção 16, Fase 5).
- **Fase 4 — Avisos e acompanhamento:** aviso de resposta no sistema e por e-mail (sem dados pessoais), status automático, fila de pendências no Painel e lembrete ao cliente com um clique respeitando a segurança do link.
- **Fase 5 — Leitura assistida de documentos (IA):** avaliação de fornecedor (mapeia `012-ia-adaptador`), extração de dados de RG, CNH e comprovante para a tela de conferência, medição de precisão por campo e caminho manual quando a IA falhar; sugestões sempre revisáveis e nada gravado automaticamente.

Itens de **segurança/LGPD** e a **validação com advogados** entram em paralelo à Fase 0, conforme seção 16.1. Novas funcionalidades que envolvem dados sensíveis, qualificação ou representante ficam condicionadas à validação jurídica da tarefa 1.4. Continuam fora deste ciclo processos e publicações, prazos e agenda, financeiro completo e assinatura eletrônica própria.

**Regra de escopo:** não adicionar funcionalidade fora das seções 5.1, 5.4 e 7. O que está em 5.3 fica de fora.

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

**Prioridade:** P0 = necessário para o primeiro produto utilizável (Fases 1–4 + 8) e itens das Fases 0–4 do próximo ciclo (seção 16.1) · P1 = Documentos IA e Análise IA no roadmap longo e leitura assistida de documentos (Fase 5 do próximo ciclo) · P2 = Assistente IA e itens pós-validação. No próximo ciclo, o recorte Word do kit (3.1–3.6) é P0; PDF/editor/IA de documentos ampla permanecem P1.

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

### 7.8. Próximo ciclo (incorporado em 25/12/2026)

> Tarefas 1.1 e 1.2 consolidam/testam requisitos já existentes (RF-28, RF-31, RF-32, RF-70, RF-71 e RNF-01/05/06/11); a tarefa 5.1 aprofunda RF-43 e RF-73. As demais funcionalidades novas do próximo ciclo entram abaixo, com a validação exigida.

| ID | Requisito | Prio | Validação |
|---|---|---|---|
| RF-80 | Formulário público destaca cada campo inválido com o motivo e preserva o que foi digitado (tarefa 0.1) | P0 | — |
| RF-81 | Painel mostra totais e itens recentes quando há clientes e atendimentos; o estado vazio só aparece sem dados (tarefa 0.2) | P0 | Produto |
| RF-82 | Publicação de formulário sem campos é impedida com explicação (tarefa 0.3) | P0 | — |
| RF-83 | Listas e auditoria mostram o mesmo horário local, com fuso padronizado (tarefa 0.4) | P0 | — |
| RF-84 | Busca ignora acentos (“acucar” encontra “Açúcar”) (tarefa 0.5) | P0 | — |
| RF-85 | Telefone formatado no preenchimento e aviso de nome repetido que permite continuar (tarefa 0.6) | P0 | Produto |
| RF-86 | Arquivar ou revogar só ocorre após confirmação (tarefa 0.7) | P0 | — |
| RF-87 | Acabamentos: nome do autor no lugar do ID na auditoria, auditoria legível, sair disponível em todas as telas e sem badges técnicos para o cliente no formulário público (tarefa 0.8) | P0 | Produto |
| RF-88 | Tempos das telas principais registrados e causa da lentidão identificada (tarefa 0.9) | P0 | — |
| RF-89 | Aviso de privacidade no formulário público visível antes do envio, com a versão registrada junto da resposta (tarefa 1.3) | P0 | Jurídica |
| RF-90 | Base legal por finalidade documentada e revisada juridicamente, incluindo dados sensíveis; consentimento só onde for a base adequada (tarefa 1.4) | P0 | Jurídica |
| RF-91 | Prazos de retenção e exclusão definidos e pedido do titular atendível (tarefa 1.5) | P0 | Jurídica |
| RF-92 | Backup e restauração testados com sucesso (tarefa 1.6) | P0 | — |
| RF-93 | Fluxo público completo testado em Android e iPhone, inclusive envio de foto (tarefa 1.7) | P0 | — |
| RF-94 | Cadastro PF ampliado: nacionalidade, estado civil e união estável, profissão, RG e órgão emissor, nascimento e endereço completo (tarefa 2.1) | P0 | Jurídica |
| RF-95 | Cadastro PJ com sede e qualificação de quem assina pela empresa (tarefa 2.2) | P0 | Jurídica |
| RF-96 | Representante de menor ou incapaz vinculado ao cliente e usado depois nos documentos (tarefa 2.3) | P0 | Jurídica |
| RF-97 | Dados do escritório e advogados (nome, OAB/UF, endereço e e-mail) reutilizáveis nos documentos (tarefa 2.4) | P0 | Produto |
| RF-98 | Cada campo de formulário mapeável indica seu destino no cadastro (tarefa 2.5) | P0 | Jurídica/produto |
| RF-99 | Conferência antes de gravar: valores atuais e novos lado a lado, aceite/recusa por campo e auditoria (tarefa 2.6) | P0 | Produto |
| RF-100 | Modelos prontos de coleta PF e PJ para o escritório enviar um link sem montar formulário do zero (tarefa 2.7) | P0 | Jurídica/produto |
| RF-101 | Três modelos de documento (procuração, contrato de honorários e declaração de hipossuficiência) redigidos e aprovados por advogado; declaração opcional por atendimento (tarefa 3.1) | P0 | Jurídica |
| RF-102 | Dados do atendimento para documentos: objeto, poderes, honorários, forma de pagamento e foro preenchidos pelo advogado (tarefa 3.2) | P0 | Jurídica/produto |
| RF-103 | Geração do kit em Word com variáveis substituídas e formatação preservada (tarefa 3.3) | P0 | — |
| RF-104 | Valor por extenso e numeração corretos com centavos e milhares; número não se repete (tarefa 3.4) | P0 | — |
| RF-105 | Geração de documento incompleto bloqueada, listando o que falta e levando ao campo (tarefa 3.5) | P0 | Produto |
| RF-106 | Histórico de documentos guardando versão do modelo, data e autor de cada geração (tarefa 3.6) | P0 | — |
| RF-107 | Aviso de resposta recebida no sistema e por e-mail, sem dados pessoais no e-mail (tarefa 4.1) | P0 | Jurídica/produto |
| RF-108 | Status automático: gerar link marca “Aguardando cliente”; resposta volta para “Em andamento” (tarefa 4.2) | P0 | Produto |
| RF-109 | Fila de pendências no Painel: respostas a conferir, links a vencer e atendimentos parados (tarefa 4.3) | P0 | Produto |
| RF-110 | Lembrete ao cliente reenviado com um clique, respeitando a segurança do link (tarefa 4.4) | P0 | Jurídica/produto |
| RF-111 | Extração assistida de dados de RG, CNH e comprovante com sugestões na tela de conferência da tarefa 2.6 (tarefa 5.2) | P1 | Jurídica |
| RF-112 | Precisão da extração medida por campo em amostra autorizada, com meta definida antes do teste (tarefa 5.3) | P1 | Jurídica/produto |
| RF-113 | Caminho manual garantido quando a leitura por IA falhar, sem impedir o preenchimento (tarefa 5.4) | P1 | — |

Itens marcados com validação jurídica só avançam após a revisão da base legal/finalidade (1.4) e, quando envolverem textos de documentos, após aprovação expressa na tarefa 3.1. Itens de produto devem ser confirmados na rodada com advogados (seção 2) antes de congelar o escopo.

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
- **Arquivos:** buckets privados, URLs temporárias, validação de tamanho/extensão/**tipo real** (magic bytes) e antivírus real antes de dados reais (tarefa 1.2 / 009.5–009.9).
- Rate limit em login, rota pública, upload e IA.
- `AuditLog` para ações sensíveis.
- **LGPD:** finalidade definida e aviso exibido na coleta, com versão do aviso registrada junto da resposta (RF-89); coletar só o necessário; base legal por finalidade revisada juridicamente, incluindo dados sensíveis, com consentimento só onde for a base adequada (RF-90); política de retenção e exclusão e atendimento a pedido do titular (RF-91/RF-71); backups e recuperação testados (RF-92/RNF-11).
- **Gate de dados reais:** até a Fase 1 do próximo ciclo (segurança/LGPD) terminar, usar apenas dados fictícios em desenvolvimento, testes, demonstrações e validação com advogados. Dados de qualificação, dados sensíveis e representante de menor/incapaz (Fase 2) ficam condicionados à validação jurídica da tarefa 1.4.
- **Qualquer falha em 1.1 ou 1.2 passa à frente de todo o resto** (seção 16.1).
- **Provedores de IA:** avaliar termos, retenção e uso de dados para treinamento **antes** de enviar documentos ou dados pessoais (tarefa 5.1); enviar só o necessário a cada processamento; sugestões da leitura assistida (Fase 5) são sempre revisáveis e nada é gravado automaticamente.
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

### 16.1. Próximo ciclo — plano incorporado de `.notes/plano-de-acao.md` (25/12/2026)

**Papel no planejamento:** este recorte orienta o próximo ciclo e complementa o roadmap longo das Fases 1–8 (IDs 001–022 preservados no quadro acima). O `PRD.md` mantém a visão de longo prazo, com as Fases 5–7 (Documentos IA ampla, Análise IA e Assistente IA) a revisar após validação; o kit em Word (Fase 3 abaixo) é a prioridade de documentos deste ciclo. Status e evidências por tarefa ficam no `.notes/todo.md`.

**Ordem do ciclo:** Fase 0 (destravar uso) → Fase 1 (segurança/LGPD, pode correr junto da 0) → Fase 2 (qualificação completa) → Fase 3 (kit em Word) → Fase 4 (avisos e acompanhamento) → Fase 5 (IA de leitura de documentos). A validação com 3–5 advogados corre em paralelo à Fase 0 e antes de construir a Fase 3.

**Premissas e regras:**

- Tamanhos: **P** (mudança localizada), **M** (várias telas ou regras), **G** (módulo novo). Prazos em datas dependem de quem vai desenvolver e serão definidos após a estimativa técnica.
- Uma fase só termina quando o critério de saída for cumprido.
- Até a Fase 1 terminar, usar apenas dados fictícios (ver seção 12).
- Itens que envolvem dados sensíveis, qualificação ou representante (2.1–2.3 e correlatos) ficam condicionados à validação jurídica da tarefa 1.4; textos de documentos (3.1) exigem aprovação de advogado.
- Preços e recursos de concorrentes citados na análise precisam ser confirmados antes de uso comercial.
- Fora de escopo agora: processos e publicações, prazos e agenda, financeiro completo e assinatura eletrônica própria.
- Qualquer falha em 1.1 ou 1.2 passa à frente de todo o resto.

**Visão das fases**

| Fase | Foco | Depende de | Critério de saída | Mapeamento no roadmap |
|---|---|---|---|---|
| 0 | Correções que travam o uso | — | Cliente conclui o formulário sem ajuda | nova tarefa `023-destravar-uso` (subtarefas 023.1–023.9 = 0.1–0.9; 0.3 já entregue na 006) |
| 1 | Segurança e LGPD | — (pode correr junto da 0) | Sem falha de acesso aberta | 002, 008, 009, 019, 020, 021 e 022 (detalhe abaixo) |
| 2 | Qualificação completa | Fase 0 | Resposta preenche o cadastro após conferência | nova tarefa `024-qualificacao-completa` (subtarefas 024.1–024.7 = 2.1–2.7) |
| 3 | Kit de documentos | Fase 2 | Kit gerado em Word sem edição dos dados | `011-documentos-modelos` e `013-documentos-geracao-edicao-export` (recorte Word do ciclo) |
| 4 | Avisos e acompanhamento | Fase 0 | Advogado sabe o que chegou sem procurar | nova tarefa `025-avisos-acompanhamento` (subtarefas 025.1–025.4 = 4.1–4.4) |
| 5 | IA de leitura de documentos | Fases 1 e 2 | Sugestões revisáveis, nada gravado sozinho | 5.1 em `012-ia-adaptador`; 5.2–5.4 em nova tarefa `026-ia-leitura-documentos` |

#### Fase 0 — Destravar o uso (`023-destravar-uso`)

| ID | Tarefa | Tam. | Critério de aceite | Mapeamento / validação |
|---|---|---|---|---|
| 0.1 | Erro por campo no formulário público | M | Cada campo inválido é destacado com o motivo; o que foi digitado permanece | 023.1 (nova 023) · — |
| 0.2 | Corrigir o Painel | M | Com clientes e atendimentos, mostra totais e itens recentes; o estado vazio só aparece sem dados | 023.2 (nova 023) · Produto |
| 0.3 | Bloquear publicação de formulário sem campos | P | A publicação é impedida com explicação | 023.3 (já entregue na 006) · — |
| 0.4 | Padronizar fuso horário | P | Listas e auditoria mostram o mesmo horário local | 023.4 (nova 023) · — |
| 0.5 | Busca sem diferenciar acentos | P | “acucar” encontra “Açúcar” | 023.5 (nova 023) · — |
| 0.6 | Máscara de telefone e aviso de nome repetido | P | Telefone formatado; aviso permite continuar | 023.6 (nova 023) · Produto |
| 0.7 | Confirmar antes de arquivar ou revogar | P | Ação só ocorre após confirmação | 023.7 (nova 023) · — |
| 0.8 | Acabamentos | M | Nome do autor no lugar do ID, auditoria legível, sair disponível em todas as telas, sem badges técnicos para o cliente | 023.8 (nova 023) · Produto |
| 0.9 | Medir a lentidão | P | Tempos das telas principais registrados e causa identificada | 023.9 (nova 023) · — |

#### Fase 1 — Segurança e LGPD (antecipada; mapeia 002/008/009/019/020/021/022)

| ID | Tarefa | Tam. | Critério de aceite | Mapeamento / validação |
|---|---|---|---|---|
| 1.1 | Testar isolamento entre escritórios | M | Uma segunda conta não acessa dados da primeira por URL, ID ou API | 002 + 009.4 (revisão ampliada em 019) · — |
| 1.2 | Testar e proteger o upload | M | Só formatos e tamanhos permitidos; arquivo abre apenas para usuário autorizado do escritório | 008 + 009.5–009.9 · — |
| 1.3 | Aviso de privacidade no formulário público | P | Visível antes do envio, com a versão registrada junto da resposta | 020 (antecipada) · Jurídica |
| 1.4 | Definir base legal por finalidade | P | Documento revisado juridicamente, incluindo dados sensíveis; consentimento só onde for a base adequada | 020 + 010 (rodada inicial) · Jurídica |
| 1.5 | Retenção e exclusão | M | Prazos definidos e pedido do titular atendível | 020 · Jurídica |
| 1.6 | Backup e restauração | P | Restauração testada com sucesso | 021 · — |
| 1.7 | Testar no celular | P | Fluxo público completo em Android e iPhone, inclusive envio de foto | 009 (quando viável) + 022 · — |

Qualquer falha em 1.1 ou 1.2 passa à frente de todo o resto.

#### Fase 2 — Qualificação completa (`024-qualificacao-completa`)

| ID | Tarefa | Tam. | Critério de aceite | Mapeamento / validação |
|---|---|---|---|---|
| 2.1 | Ampliar cadastro PF | M | Nacionalidade, estado civil e união estável, profissão, RG e órgão emissor, nascimento, endereço completo | 024.1 · Jurídica (condicionada à 1.4) |
| 2.2 | Cadastro PJ e representante | M | Sede e qualificação de quem assina pela empresa | 024.2 · Jurídica (condicionada à 1.4) |
| 2.3 | Representante de menor ou incapaz | M | Cliente vinculado ao representante, usado depois nos documentos | 024.3 · Jurídica (condicionada à 1.4) |
| 2.4 | Dados do escritório e advogados | M | Nome, OAB/UF, endereço e e-mail reutilizáveis nos documentos | 024.4 · Produto |
| 2.5 | Mapear campo do formulário para o cadastro | G | Cada campo mapeável indica seu destino | 024.5 · Jurídica/produto |
| 2.6 | Conferência antes de gravar | M | Valores atuais e novos lado a lado; advogado aceita ou recusa cada um; auditoria registra | 024.6 · Produto |
| 2.7 | Modelos prontos de coleta PF e PJ | P | Escritório envia um link sem montar formulário do zero | 024.7 · Jurídica/produto |

#### Fase 3 — Kit de documentos (`011-documentos-modelos` + `013-documentos-geracao-edicao-export`, recorte Word)

| ID | Tarefa | Tam. | Critério de aceite | Mapeamento / validação |
|---|---|---|---|---|
| 3.1 | Redigir e revisar os três modelos | M | Textos aprovados por advogado | 011 · Jurídica |
| 3.2 | Dados do atendimento | M | Objeto, poderes, honorários, forma de pagamento e foro preenchidos pelo advogado | 011 + 004 · Jurídica/produto |
| 3.3 | Geração em Word | G | Três arquivos com variáveis substituídas e formatação preservada | 013 (recorte Word) · — |
| 3.4 | Valor por extenso e numeração | P | Corretos com centavos e milhares; número não se repete | 013 · — |
| 3.5 | Bloquear documento incompleto | P | Lista o que falta e leva ao campo | 013 · Produto |
| 3.6 | Histórico de documentos | M | Cada geração guarda versão do modelo, data e autor | 013 · — |

A declaração de hipossuficiência é opcional em cada atendimento. PDF e editor de modelos ficam para uma versão seguinte (roadmap longo, Fase 5 do PRD).

#### Fase 4 — Avisos e acompanhamento (`025-avisos-acompanhamento`)

| ID | Tarefa | Tam. | Critério de aceite | Mapeamento / validação |
|---|---|---|---|---|
| 4.1 | Aviso de resposta recebida | M | Aviso no sistema e por e-mail, sem dados pessoais no e-mail | 025.1 · Jurídica/produto |
| 4.2 | Status automático | P | Gerar link marca “Aguardando cliente”; resposta volta para “Em andamento” | 025.2 (integra 004) · Produto |
| 4.3 | Fila de pendências no Painel | M | Respostas a conferir, links a vencer e atendimentos parados | 025.3 (integra 023/0.2) · Produto |
| 4.4 | Lembrete ao cliente | M | Advogado reenvia com um clique, respeitando a segurança do link | 025.4 · Jurídica/produto |

#### Fase 5 — IA de leitura de documentos (`012-ia-adaptador` + `026-ia-leitura-documentos`)

| ID | Tarefa | Tam. | Critério de aceite | Mapeamento / validação |
|---|---|---|---|---|
| 5.1 | Avaliar fornecedor | M | Tratamento de dados, retenção, uso para treino e custo por documento aprovados | 012 · Jurídica/produto |
| 5.2 | Extrair dados de RG, CNH e comprovante | G | Sugestões entram na tela de conferência da tarefa 2.6 | 026.1 (depende de 5.1 e 1.4) · Jurídica |
| 5.3 | Medir precisão | M | Taxa de acerto por campo em amostra autorizada; meta definida antes do teste | 026.2 · Jurídica/produto |
| 5.4 | Caminho sem IA | P | Falha na leitura não impede o preenchimento manual | 026.3 · — |

Sugestões de leitura são sempre revisáveis e nada é gravado sozinho; a tela de conferência é a da tarefa 2.6.

#### Validação com advogados (antecipada)

Rodar em paralelo à Fase 0, antes de construir a Fase 3. Mapeia a rodada inicial de `010-validacao-pilotos`, sem substituir a validação ampla após a Fase 4:

- [ ] Selecionar 3 a 5 advogados, de preferência de áreas diferentes.
- [ ] Mostrar o link de coleta e um kit montado à mão com dados fictícios.
- [ ] Perguntar como fazem hoje, quanto tempo leva e o que já pagam.
- [ ] Pedir um compromisso concreto, como um teste com prazo ou uma proposta de preço.

**Decisão:** se a maioria não quiser usar o kit no próximo cliente, revisar a Fase 3 antes de desenvolver.

Métricas em §3; riscos em §18.

**Próximos passos do ciclo**

- [ ] Definir responsável por produto, desenvolvimento e revisão jurídica.
- [ ] Estimar as Fases 0 e 1 e marcar datas.
- [ ] Abrir/confirmar as tarefas 0.1, 0.2, 0.3 e 1.1 (0.3 já atendida na 006; revisar critério e registro).
- [ ] Convidar os advogados para a validação.

## 17. Decisões pendentes

Hipóteses de trabalho, **não** decisões confirmadas. Ao fechar cada uma, registrar em `.notes/000-decisoes-tecnicas.md` (data + decisão + justificativa; nunca apagar linha, usar "revisto em DD/MM").

**Status em 25/12/2026:** D-04, D-05, D-06, D-10, D-12 e D-13 estão fechadas para este ciclo (ver `.notes/000-decisoes-tecnicas.md`); D-01, D-02, D-03, D-07, D-08, D-09 e D-11 permanecem pendentes. O plano do próximo ciclo não fecha D-07 nem D-08 automaticamente (observações abaixo).

| # | Decisão | Opções / observação |
|---|---|---|
| D-01 | Público inicial | Diferentes áreas **ou** foco em uma área jurídica |
| D-02 | Provedor de IA | Uma API inicial **ou** camada para alternar desde o começo (recomendado: adaptador) |
| D-03 | Estratégia de lançamento | MVP enxuto com poucos pilotos **ou** versão mais completa |
| D-04 | Coleta: uma ou várias respostas por link? | Impacta modelagem de `IntakeLink`/`IntakeSubmission` |
| D-05 | Cliente pode salvar e retomar o preenchimento? | Impacta estado `STARTED` e rascunhos |
| D-06 | Tipos e tamanhos de arquivo permitidos | Definir lista e limites |
| D-07 | Modelos de documento prioritários e revisão jurídica dos modelos iniciais | Quem valida e como. Próximo ciclo (16.1) prioriza os três modelos da Fase 3 (procuração, contrato de honorários e declaração de hipossuficiência, esta opcional por atendimento) com textos aprovados por advogado (3.1); a decisão continua pendente até a revisão jurídica dos textos e definição de quem valida |
| D-08 | Formatos de exportação indispensáveis | PDF e DOCX são o plano base. Próximo ciclo (16.1) prioriza a geração em Word do kit (3.3); PDF, editor de modelos e IA de documentos ampla permanecem no roadmap longo (Fase 5). A decisão definitiva de formatos continua pendente |
| D-09 | Modelo de cobrança e limites de uso de IA | Define `RF-63` |
| D-10 | RLS no Postgres além do `tenantDb()` | Só após definir estratégia de conexão |
| D-11 | Mecanismo de processamento assíncrono (fila/worker) | Compatível com Vercel; RNF-07 |
| D-12 | Papéis iniciais (`OWNER`/`ADMIN`/`MEMBER`) e convites | Convites ficam pós-MVP (gestão de equipe) |
| D-13 | Armazenamento do token: só hash ou hash + prefixo exibível | Afeta UX de "copiar link" depois de criado |

## 18. Riscos

| Risco | Mitigação |
|---|---|
| Vazamento entre escritórios ou de anexos | `tenantDb()`, SQL cru bloqueado, teste estrutural do schema, testes de isolamento, RLS avaliada; Fase 1 do próximo ciclo antes de dados reais; qualquer falha em 1.1/1.2 passa à frente de tudo |
| Link de coleta adivinhado ou reutilizado | Alta entropia, hash, validade, revogação, rate limit |
| Upload malicioso | Validação de tipo real/tamanho, bucket privado, URLs temporárias; antivírus real e endurecimento em 1.2/009.5–009.9 |
| Dados sensíveis enviados a provedor de IA | Avaliar termos/retenção (5.1), enviar o mínimo, adaptador, registro sem conteúdo; sugestões revisáveis (5.2–5.4) |
| Documento com texto ou dado errado | Revisão jurídica do modelo (3.1) e conferência pelo advogado antes de gravar (2.6); bloqueio de documento incompleto (3.5) |
| Advogados não verem valor no kit | Validação com 3–5 advogados em paralelo à Fase 0, antes da Fase 3; revisar a Fase 3 se a maioria não quiser usar o kit no próximo cliente |
| Dados sensíveis de qualificação/representante antes da base legal | Condicionar 2.1–2.3 à validação jurídica da 1.4; usar somente dados fictícios até o fim da Fase 1 |
| Escopo virar sistema de gestão jurídica | Manter a lista de fora de escopo (seção 5.3 e 16.1); escopo congelado por bloco |
| Minuta tratada como garantia jurídica | Avisos visíveis, fluxo obrigatório de revisão e aprovação |
| Construir demais antes de validar | Marco de validação após a Fase 4 e rodada inicial com 3–5 advogados em paralelo à Fase 0; escopo congelado por bloco |
| Processos longos estourando limite de função | Processamento assíncrono com `AIJob`, retry e idempotência |
| Custos de IA fora de controle | Limites por organização, registro de consumo, revisão na Fase 8 e avaliação de custo por documento em 5.1 |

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

No próximo ciclo (seção 16.1), a sequência é **destravar o uso (Fase 0) → segurança/LGPD (Fase 1, com dados fictícios até o gate) → qualificação completa (Fase 2) → kit de documentos em Word (Fase 3) → avisos e acompanhamento (Fase 4) → leitura assistida de RG/CNH/comprovante (Fase 5)**, sempre com sugestões revisáveis e nada gravado automaticamente. Documentos IA amplos (PDF/editor/IA), Análise IA e Assistente IA continuam no roadmap longo (Fases 5–7 do PRD), a revisar após a validação com advogados e pilotos.
