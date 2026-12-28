# Provisionamento do piloto no Supabase (projeto novo e vazio)

Runbook para preparar o piloto em um **projeto Supabase novo e vazio**, separado
do projeto legado. Nenhuma etapa deste documento deve ser executada contra o
projeto antigo; qualquer ação que altere dados remotos (migrations, uploads,
criação de recursos) exige confirmação explícita antes.

## Regras de segurança

- O projeto legado é somente leitura para inventário/diagnóstico; não apague,
  migre nem reutilize o bucket dele.
- Não rode `npm run db:seed`, testes (`npm test`) ou `npm run e2e` contra o
  piloto: seed/testes recusam banco não local e contêm dados fictícios.
- Segredos ficam apenas em `.env.pilot` (ignorado pelo git) e nas variáveis
  do provedor; nunca em mensagens, prints, issues ou commits.
- A conta demo é proibida no piloto (`npm run db:check-pilot`).
- Antes de dados reais: validar backup/PITR, LGPD e o ensaio de restauração no
  piloto (`docs/BACKUP-E-RECUPERACAO.md`).

## O que criar no painel do Supabase

1. **Projeto novo** em uma organização separada/adequada:
   - Nome sugerido: `jusscale-pilot` (ou `jusscale-piloto`).
   - Região: `sa-east-1` (South America East, São Paulo) para ficar próximo
     dos usuários e dos serviços já usados.
   - Senha forte do banco, guardada no gerenciador de segredos.
   - Anote o **project ref** (ex.: `abcdefghijklmnopqrst`) e a região.
2. **Project Settings → Database**:
   - Copie a **connection string do pooler (transação, porta 6543)** para
     `DATABASE_URL` (runtime da aplicação/Prisma).
   - Copie a **connection string direta** (`db.<ref>.supabase.co:5432`) para
     `DIRECT_URL` (migrations). Se a rede do ambiente de deploy não suportar
     IPv6, use o pooler em modo sessão (porta 5432) e confirme que
     `prisma migrate status` funciona antes de migrar.
   - Não habilite acesso público ao banco.
3. **Backups/PITR**: o Supabase normalmente já cria backups automáticos do
   projeto; confirme no plano quais retenções/PITR estão ativos antes de dados
   reais e registre no checklist do piloto.
4. **Storage → Buckets → New bucket**:
   - Nome sugerido: `jusscale-pilot-files` (mesmo valor de
     `STORAGE_S3_BUCKET`).
   - **Public bucket: DESMARCADO** (privado). Não crie policies anônimas de
     `SELECT`/`INSERT`/`UPDATE`/`DELETE` em `storage.objects` para esse bucket.
   - Limite máximo de arquivo: `10 MB` (o app também limita; ver
     `lib/storage/types.ts`).
   - Tipos de arquivo aceitos pelo app: `pdf`, `jpg`/`jpeg`, `png`, `webp`,
     `docx`, `xlsx`, `txt` (com validação de magic bytes no servidor).
5. **Storage → Settings → S3 connection / Access keys**:
   - Habilite o acesso S3, se necessário.
   - Gere um par de **Access Key ID** e **Secret Access Key** (`Secret` é
     exibido uma única vez). Essas chaves dão acesso total ao Storage e são
     **somente para servidor**; nunca use em variável `NEXT_PUBLIC_*`.
   - Copie a **endpoint URL** S3 (`https://<ref>.storage.supabase.co/storage/v1/s3`,
     endpoint direto recomendado pelo Supabase) e a região para
     `STORAGE_S3_ENDPOINT`/`STORAGE_S3_REGION`.
   - Configure CORS do Storage para aceitar `PUT`/`GET`/`HEAD` a partir da
     origem HTTPS do piloto (`BETTER_AUTH_URL`), com `Content-Type` permitido.
     Em projetos hospedados, confira a seção de configuração do Storage (ou
     `OPTIONS` no endpoint) antes do teste de upload pelo navegador.
6. **Authentication (se usar OAuth/redirect)**: mantenha apenas o que o app
   usa; o Better Auth usa as tabelas Prisma do próprio banco, não o schema
   `auth.users` do Supabase.

## Variáveis a preencher em `.env.pilot` (local, ignorado)

Copie `.env.pilot.example` para `.env.pilot` e preencha; não cole os valores
no chat.

| Variável                                                    | Onde obter/gerar                                                                                                                |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                              | Supabase → Database → pooler transação (6543)                                                                                   |
| `DIRECT_URL`                                                | Supabase → Database → conexão direta (5432) ou pooler sessão                                                                    |
| `BETTER_AUTH_SECRET`                                        | `openssl rand -base64 48` (mínimo 32 caracteres)                                                                                |
| `BETTER_AUTH_URL`                                           | URL pública HTTPS do piloto (ex.: `https://app.seudominio.com.br`)                                                              |
| `RESEND_API_KEY`                                            | Resend → API Keys (obrigatória em runtime de produção)                                                                          |
| `EMAIL_FROM`                                                | Remetente verificado no Resend (ex.: `JusScale AI <contato@seudominio>`); `onboarding@resend.dev` só serve para testes iniciais |
| `RATE_LIMIT_SALT`                                           | `openssl rand -base64 48` (mínimo 32 caracteres)                                                                                |
| `STORAGE_S3_ENDPOINT`                                       | Storage → S3 connection (`https://<ref>.storage.supabase.co/storage/v1/s3`)                                                     |
| `STORAGE_S3_REGION`                                         | Região do projeto (`sa-east-1`)                                                                                                 |
| `STORAGE_S3_BUCKET`                                         | Nome do bucket privado criado                                                                                                   |
| `STORAGE_S3_ACCESS_KEY_ID` / `STORAGE_S3_SECRET_ACCESS_KEY` | Storage → Settings → S3 access keys                                                                                             |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`                     | Sentry → projeto Next.js → Client/Server DSN (para o teste de PII)                                                              |
| `SENTRY_ORG` / `SENTRY_PROJECT` / `SENTRY_AUTH_TOKEN`       | Opcionais; upload de sourcemaps está desligado                                                                                  |

Também configure essas variáveis no painel da Vercel (Preview/Production,
conforme o ambiente) — nunca commite `.env.pilot`.

## Validação e ordem de execução

```bash
cp .env.pilot.example .env.pilot
# preencha .env.pilot com o projeto NOVO
npm run db:pilot-preflight   # somente leitura; exige public vazio e bucket privado
```

O `db:pilot-preflight` (`scripts/pilot-preflight.mjs`):

- recusa hosts locais, placeholders, segredos curtos, storage incompleto e
  referências de projeto Supabase divergentes entre banco e endpoint S3;
- compara com o `.env` local para não reutilizar o banco de desenvolvimento;
- conecta em transação `READ ONLY`, exige `public` sem tabelas e, quando
  acessível, confirma que o bucket existe com `public=false`;
- nunca imprime senha, token, chave S3 ou URL completa.

Depois que o pré-voo passar e houver autorização explícita para alterar o
banco remoto:

```bash
# Exemplo de carregamento do arquivo de piloto no processo do Prisma.
# O comando é destrutivo apenas no sentido de criar schema; confirme antes.
set -a && . ./.env.pilot && set +a
npm run db:deploy
npm run db:check-pilot   # sem demo/E2E; não executa seed
```

Em produção/Vercel, o boot também exige `RESEND_API_KEY` e as cinco variáveis
`STORAGE_S3_*` (`lib/env.ts`). O build fica isento apenas de
`NEXT_PHASE=phase-production-build`.

## Critérios de pronto do ambiente

- [ ] Projeto Supabase novo criado, região `sa-east-1`, sem relação com o
      projeto legado.
- [ ] `.env.pilot` preenchido e fora do git (`git check-ignore .env.pilot`).
- [ ] `npm run db:pilot-preflight` retorna `Pré-voo OK`.
- [ ] Migrations aplicadas com autorização e `npm run db:check-pilot` retorna
      `0` demo/E2E.
- [ ] Bucket privado criado (`public=false`) e credenciais S3 somente no
      servidor.
- [ ] Variáveis configuradas na Vercel e deploy de preview/produção validado.
- [ ] Backup/PITR confirmados e Sentry testado sem PII antes de dados reais.
