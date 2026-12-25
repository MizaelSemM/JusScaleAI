# JusScale AI — Plano de ação

Base: análise exploratória de 24/12/2026 · Versão 1, para revisão

> **Incorporado ao plano oficial em 25/12/2026:** ver `PRD.md` §16.1 e `.notes/todo.md` (status e evidências). Este arquivo permanece como registro da proposta original.

## Resumo

**Objetivo:** o advogado envia um link, o cliente preenche, o advogado confere e sai com o kit de documentos pronto (procuração, contrato de honorários e declaração de hipossuficiência).

**Ponto de partida:** cadastro, atendimentos, construtor de formulários com versões, link de uso único e auditoria já funcionam. Faltam a qualificação completa, os documentos e os avisos.

**Ordem:** corrigir o que trava o uso → proteger os dados → completar a qualificação → gerar documentos → avisar → aplicar IA.

## Premissas e regras de trabalho

- Tamanhos relativos: **P** (mudança localizada), **M** (várias telas ou regras), **G** (módulo novo). Prazos em datas dependem de quem vai desenvolver e devem ser definidos após a estimativa técnica.
- Uma fase só termina quando o critério de saída for cumprido.
- Até a Fase 1 terminar, usar apenas dados fictícios.
- Preços e recursos de concorrentes citados na análise precisam ser confirmados antes de uso comercial.
- Fora de escopo agora: processos e publicações, prazos e agenda, financeiro completo, assinatura eletrônica própria.

## Visão das fases

| Fase | Foco                        | Depende de                 | Critério de saída                             |
| ---- | --------------------------- | -------------------------- | --------------------------------------------- |
| 0    | Correções que travam o uso  | —                          | Cliente conclui o formulário sem ajuda        |
| 1    | Segurança e LGPD            | — (pode correr junto da 0) | Sem falha de acesso aberta                    |
| 2    | Qualificação completa       | Fase 0                     | Resposta preenche o cadastro após conferência |
| 3    | Kit de documentos           | Fase 2                     | Kit gerado em Word sem edição dos dados       |
| 4    | Avisos e acompanhamento     | Fase 0                     | Advogado sabe o que chegou sem procurar       |
| 5    | IA de leitura de documentos | Fases 1 e 2                | Sugestões revisáveis, nada gravado sozinho    |

## Fase 0 — Destravar o uso

| ID  | Tarefa                                       | Tam. | Critério de aceite                                                                                                     |
| --- | -------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------- |
| 0.1 | Erro por campo no formulário público         | M    | Cada campo inválido é destacado com o motivo; o que foi digitado permanece                                             |
| 0.2 | Corrigir o Painel                            | M    | Com clientes e atendimentos, mostra totais e itens recentes; o estado vazio só aparece sem dados                       |
| 0.3 | Bloquear publicação de formulário sem campos | P    | A publicação é impedida com explicação                                                                                 |
| 0.4 | Padronizar fuso horário                      | P    | Listas e auditoria mostram o mesmo horário local                                                                       |
| 0.5 | Busca sem diferenciar acentos                | P    | “acucar” encontra “Açúcar”                                                                                             |
| 0.6 | Máscara de telefone e aviso de nome repetido | P    | Telefone formatado; aviso permite continuar                                                                            |
| 0.7 | Confirmar antes de arquivar ou revogar       | P    | Ação só ocorre após confirmação                                                                                        |
| 0.8 | Acabamentos                                  | M    | Nome do autor no lugar do ID, auditoria legível, sair disponível em todas as telas, sem badges técnicos para o cliente |
| 0.9 | Medir a lentidão                             | P    | Tempos das telas principais registrados e causa identificada                                                           |

## Fase 1 — Segurança e LGPD

| ID  | Tarefa                                     | Tam. | Critério de aceite                                                                                     |
| --- | ------------------------------------------ | ---- | ------------------------------------------------------------------------------------------------------ |
| 1.1 | Testar isolamento entre escritórios        | M    | Uma segunda conta não acessa dados da primeira por URL, ID ou API                                      |
| 1.2 | Testar e proteger o upload                 | M    | Só formatos e tamanhos permitidos; arquivo abre apenas para usuário autorizado do escritório           |
| 1.3 | Aviso de privacidade no formulário público | P    | Visível antes do envio, com a versão registrada junto da resposta                                      |
| 1.4 | Definir base legal por finalidade          | P    | Documento revisado juridicamente, incluindo dados sensíveis; consentimento só onde for a base adequada |
| 1.5 | Retenção e exclusão                        | M    | Prazos definidos e pedido do titular atendível                                                         |
| 1.6 | Backup e restauração                       | P    | Restauração testada com sucesso                                                                        |
| 1.7 | Testar no celular                          | P    | Fluxo público completo em Android e iPhone, inclusive envio de foto                                    |

Qualquer falha em 1.1 ou 1.2 passa à frente de todo o resto.

## Fase 2 — Qualificação completa

| ID  | Tarefa                                     | Tam. | Critério de aceite                                                                                        |
| --- | ------------------------------------------ | ---- | --------------------------------------------------------------------------------------------------------- |
| 2.1 | Ampliar cadastro PF                        | M    | Nacionalidade, estado civil e união estável, profissão, RG e órgão emissor, nascimento, endereço completo |
| 2.2 | Cadastro PJ e representante                | M    | Sede e qualificação de quem assina pela empresa                                                           |
| 2.3 | Representante de menor ou incapaz          | M    | Cliente vinculado ao representante, usado depois nos documentos                                           |
| 2.4 | Dados do escritório e advogados            | M    | Nome, OAB/UF, endereço e e-mail reutilizáveis nos documentos                                              |
| 2.5 | Mapear campo do formulário para o cadastro | G    | Cada campo mapeável indica seu destino                                                                    |
| 2.6 | Conferência antes de gravar                | M    | Valores atuais e novos lado a lado; advogado aceita ou recusa cada um; auditoria registra                 |
| 2.7 | Modelos prontos de coleta PF e PJ          | P    | Escritório envia um link sem montar formulário do zero                                                    |

## Fase 3 — Kit de documentos

| ID  | Tarefa                            | Tam. | Critério de aceite                                                               |
| --- | --------------------------------- | ---- | -------------------------------------------------------------------------------- |
| 3.1 | Redigir e revisar os três modelos | M    | Textos aprovados por advogado                                                    |
| 3.2 | Dados do atendimento              | M    | Objeto, poderes, honorários, forma de pagamento e foro preenchidos pelo advogado |
| 3.3 | Geração em Word                   | G    | Três arquivos com variáveis substituídas e formatação preservada                 |
| 3.4 | Valor por extenso e numeração     | P    | Corretos com centavos e milhares; número não se repete                           |
| 3.5 | Bloquear documento incompleto     | P    | Lista o que falta e leva ao campo                                                |
| 3.6 | Histórico de documentos           | M    | Cada geração guarda versão do modelo, data e autor                               |

A declaração de hipossuficiência é opcional em cada atendimento. PDF e editor de modelos ficam para uma versão seguinte.

## Fase 4 — Avisos e acompanhamento

| ID  | Tarefa                       | Tam. | Critério de aceite                                                        |
| --- | ---------------------------- | ---- | ------------------------------------------------------------------------- |
| 4.1 | Aviso de resposta recebida   | M    | Aviso no sistema e por e-mail, sem dados pessoais no e-mail               |
| 4.2 | Status automático            | P    | Gerar link marca “Aguardando cliente”; resposta volta para “Em andamento” |
| 4.3 | Fila de pendências no Painel | M    | Respostas a conferir, links a vencer e atendimentos parados               |
| 4.4 | Lembrete ao cliente          | M    | Advogado reenvia com um clique, respeitando a segurança do link           |

## Fase 5 — IA de leitura de documentos

| ID  | Tarefa                                 | Tam. | Critério de aceite                                                             |
| --- | -------------------------------------- | ---- | ------------------------------------------------------------------------------ |
| 5.1 | Avaliar fornecedor                     | M    | Tratamento de dados, retenção, uso para treino e custo por documento aprovados |
| 5.2 | Extrair dados de RG, CNH e comprovante | G    | Sugestões entram na tela de conferência da tarefa 2.6                          |
| 5.3 | Medir precisão                         | M    | Taxa de acerto por campo em amostra autorizada; meta definida antes do teste   |
| 5.4 | Caminho sem IA                         | P    | Falha na leitura não impede o preenchimento manual                             |

## Validação com advogados

Rodar em paralelo à Fase 0, antes de construir a Fase 3.

- [ ] Selecionar 3 a 5 advogados, de preferência de áreas diferentes.
- [ ] Mostrar o link de coleta e um kit montado à mão com dados fictícios.
- [ ] Perguntar como fazem hoje, quanto tempo leva e o que já pagam.
- [ ] Pedir um compromisso concreto, como um teste com prazo ou uma proposta de preço.

**Decisão:** se a maioria não quiser usar o kit no próximo cliente, revisar a Fase 3 antes de desenvolver.

## Métricas

| Métrica                 | Como medir                                     |
| ----------------------- | ---------------------------------------------- |
| Conclusão do formulário | Envios ÷ links abertos                         |
| Tempo de coleta         | Do link gerado à resposta recebida             |
| Tempo até o kit         | Da resposta ao documento gerado                |
| Edição manual           | Documentos que precisaram de correção de dados |
| Uso recorrente          | Escritórios que geram coleta toda semana       |

A primeira medição serve de linha de base; as metas saem dela.

## Riscos

| Risco                                    | Resposta                                               |
| ---------------------------------------- | ------------------------------------------------------ |
| Vazamento entre escritórios ou de anexos | Fase 1 antes de dados reais                            |
| Documento com texto ou dado errado       | Revisão jurídica do modelo e conferência pelo advogado |
| Advogados não verem valor no kit         | Validação antes da Fase 3                              |
| Escopo virar sistema de gestão jurídica  | Manter a lista de fora de escopo                       |

## Próximos passos

- [ ] Definir responsável por produto, desenvolvimento e revisão jurídica.
- [ ] Estimar as Fases 0 e 1 e marcar datas.
- [ ] Abrir as tarefas 0.1, 0.2, 0.3 e 1.1.
- [ ] Convidar os advogados para a validação.
