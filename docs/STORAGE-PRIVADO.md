# Storage privado de arquivos

Arquivos enviados pela coleta pública nunca ficam em disco do servidor nem em
bucket público. O fluxo usa um bucket S3-compatível privado (Supabase Storage
S3, AWS S3 ou MinIO) com URLs pré-assinadas de curta duração e autorização por
organização no download.

## Bucket e credenciais

1. Crie o bucket como **privado** (sem acesso público/anônimo).
   - Supabase Storage: crie o bucket sem marcar "Public bucket"; bloqueie
     listagem/leitura pública. A aplicação usa as chaves S3 do projeto
     (`STORAGE_S3_ACCESS_KEY_ID`/`STORAGE_S3_SECRET_ACCESS_KEY`) apenas no
     servidor.
   - AWS S3: mantenha Block Public Access habilitado e bucket policy sem
     `Principal: "*"`.
2. Configure CORS para permitir `PUT` direto do navegador a partir da origem da
   aplicação (`BETTER_AUTH_URL`), com o header `Content-Type` e os headers
   expostos necessários. O endpoint precisa ser HTTPS em produção.
3. Preencha todas as cinco variáveis `STORAGE_S3_*` no ambiente de piloto/
   produção (`STORAGE_S3_ENDPOINT`, `STORAGE_S3_REGION`, `STORAGE_S3_BUCKET`,
   `STORAGE_S3_ACCESS_KEY_ID`, `STORAGE_S3_SECRET_ACCESS_KEY`). Em runtime de
   produção o boot falha se o storage não estiver configurado; configuração
   parcial também é rejeitada em `lib/env.ts`. O adapter em memória só existe
   em `NODE_ENV=test`; o adapter local de E2E é bloqueado em produção da Vercel.

## Fluxo de upload (privado)

1. `startUpload` valida token/rate limit e pré-registra `UploadedFile` como
   `PENDENTE` com `storageKey` gerada no servidor (`<organizationId>/<fileId>`),
   nunca derivada do nome original.
2. O servidor devolve uma URL pré-assinada `PUT` (TTL de 300s, assinando
   `Content-Type`). O navegador envia o arquivo direto ao bucket privado.
3. `confirmUpload` confere no storage existência, tamanho real, content-type,
   limite por arquivo/submissão e magic bytes/OOXML; executa o hook de scan
   (`scanFile`) e marca `CONFIRMADO`. Nenhuma URL pública permanente é gerada.
4. Uploads pendentes antigos são expurgados por `purgeExpiredPendingUploads`
   (24h por padrão), removendo o objeto do bucket.

## Download autorizado por organização

- A rota `GET /api/arquivos/[fileId]` exige sessão via `withSession()` e
  resolve a organização ativa no servidor (`?org=` só seleciona entre
  Memberships válidas; nunca vem do cliente como autorização).
- `getFileDownloadUrl` consulta `UploadedFile` via `tenantDb()`, então arquivo
  de outra organização não é encontrado; só permite `CONFIRMADO`, vinculado a
  uma resposta e não `INFECTADO`.
- A resposta é um `302` para URL assinada `GET` com TTL máximo de 60s e
  `response-content-disposition=attachment`; a auditoria registra
  `file.downloaded` sem nome de arquivo/PII. Erros retornam 404/403/503/500
  genéricos com headers de segurança (`nosniff`, CSP restritiva, cache
  privado/no-store).

## Validação

- Unitários: `tests/unit/storage-adapters.test.ts`,
  `tests/unit/storage-file-policy.test.ts`, `tests/unit/download-route.test.ts`,
  `tests/unit/responses-service.test.ts`.
- Integração: `tests/integration/public-submissions.test.ts` cobre storageKey,
  FKs entre organizações e bloqueio de leitura/download cross-tenant.
- E2E: `e2e/organization-isolation.spec.ts` prova que a organização B recebe
  404/403 sem URL assinada nem auditoria, enquanto A baixa os bytes originais.
