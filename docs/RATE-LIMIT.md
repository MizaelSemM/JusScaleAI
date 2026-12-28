# Rate limit compartilhado entre instâncias

A superfície pública de coleta (`/c/[token]` e Server Actions públicas de
upload/envio) usa rate limit persistido no PostgreSQL, não em memória. Assim,
todas as instâncias do servidor (por exemplo, funções serverless da Vercel)
compartilham os mesmos contadores durante a janela.

## Como funciona

- Implementação pura em `lib/rate-limit.ts`; persistência em
  `server/services/public-links.ts`.
- Tabela `rate_limit_counters` (model `RateLimitCounter`, migration
  `20261222090000_rate_limit_counters`), fora do escopo multi-tenant por ser
  infraestrutura de proteção global.
- Janela fixa de 60s alinhada ao epoch, chave única
  `(scope, key_hash, window_start)` e incremento atômico via `upsert`
  (`count = count + 1`) no Postgres.
- Escopos e limites:

| Escopo           | Limite/min | Uso                                                                    |
| ---------------- | ---------: | ---------------------------------------------------------------------- |
| `token_read`     |         30 | Renderização `GET`/`HEAD` de `/c/*`                                    |
| `token_invalid`  |         10 | Token inexistente/expirado/revogado/respondido, com atraso progressivo |
| `upload_start`   |         20 | Início de upload público pré-assinado                                  |
| `upload_confirm` |         30 | Confirmação de upload público                                          |
| `submit`         |         10 | Envio de resposta pública                                              |

- O IP do cliente nunca é gravado em claro. `key_hash` é
  `HMAC-SHA256(IP normalizado, sal rotativo diário)`, derivado de
  `RATE_LIMIT_SALT` (recomendado, mínimo 32 caracteres) ou de
  `BETTER_AUTH_SECRET` quando o sal dedicado não está configurado. Todas as
  instâncias precisam compartilhar o mesmo segredo para produzir as mesmas
  chaves.
- O `token_invalid` bloqueado também impede a leitura (`peekScopedRateLimit`).
- O expurgo de janelas expiradas ocorre de forma oportunista no primeiro hit
  de uma janela nova e também pode ser chamado explicitamente por
  `purgeExpiredRateLimitCounters(now)` (cron/script).

## Comportamento em falha

Se o PostgreSQL estiver indisponível, a verificação falha fechada (a rota
pública responde erro genérico em vez de liberar sem limite). Nenhum token,
IP, resposta ou nome de arquivo é registrado em logs, Sentry ou mensagens de
erro.

## Operação e validação

- Aplique as migrations em cada ambiente antes de subir a aplicação
  (`npm run db:deploy`).
- Confira que `DATABASE_URL` de produção aponta para o Postgres gerenciado e
  que todas as instâncias recebem o mesmo `RATE_LIMIT_SALT` (ou o mesmo
  `BETTER_AUTH_SECRET`). Em `.env.pilot.example` o sal dedicado já está
  previsto.
- Testes: `tests/unit/rate-limit.test.ts` cobre normalização de IP, HMAC,
  janelas, limites e atraso progressivo; `tests/integration/rate-limit.test.ts`
  roda contra Postgres real e cobre off-by-one, bloqueio/liberação, isolamento
  por IP/escopo, concorrência, ausência de IP em claro, expurgo e
  compartilhamento do contador entre conexões independentes (múltiplas
  instâncias). `e2e/public-security.spec.ts` cobre o `429` com `Retry-After` e
  headers de segurança.
