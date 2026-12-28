# Backup, restauração e continuidade

Documento operacional do JusScale AI. Cobre o banco PostgreSQL (Supabase),
o bucket privado de arquivos e o ensaio de restauração local. A política de
retenção de dados pessoais está em [`RETENCAO-LGPD.md`](./RETENCAO-LGPD.md).

## Ativos cobertos

| Ativo                   | Onde vive                                                             | Backup                                                                                                            |
| ----------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Banco da aplicação      | PostgreSQL gerenciado (Supabase, região `sa-east-1`)                  | Backups automáticos do Supabase + PITR se disponível no plano; dumps lógicos periódicos (`pg_dump` custom-format) |
| Arquivos enviados       | Bucket S3-compatível privado (sem leitura pública)                    | Cópia/sincronização periódica para bucket privado separado de backup, com versionamento/lifecycle                 |
| Segredos e configuração | Variáveis do provedor (Vercel/Supabase) e `.env.pilot` local ignorado | Guardados no gerenciador de segredos do provedor; nunca no git                                                    |

O banco guarda metadados (`UploadedFile.storageKey`); os bytes ficam no bucket.
Um restore completo do banco sem o bucket deixa respostas sem os arquivos
correspondentes, e vice-versa.

## Política de backup (proposta operacional)

Metas iniciais a confirmar com o provedor e o responsável técnico antes do
piloto com dados reais:

- **PostgreSQL:** backups automáticos diários no Supabase com retenção mínima
  de 30 dias; habilitar Point-in-Time Recovery (PITR) se o plano contratado
  oferecer (RPO de minutos). Dump lógico semanal em formato custom
  (`pg_dump --format=custom --no-owner --no-privileges`) com retenção de 90
  dias, armazenado em local restrito e criptografado.
- **Storage:** sincronização diária do bucket privado para um bucket de backup
  separado, também privado, com lifecycle equivalente (diário 30 dias/semanal
  90 dias). O bucket de backup não pode ter leitura pública nem listagem
  anônima.
- **Metas de recuperação:** RPO alvo ≤ 24 h (ou minutos com PITR) e RTO alvo
  ≤ 4 h. Registrar a data/hora e o checksum SHA-256 de cada dump.
- **Acesso e segurança:** acesso aos backups restrito a administradores da
  organização; criptografia em repouso e em trânsito; MFA no provedor;
  credenciais de backup nunca reutilizam a senha do banco da aplicação.
- **Retenção de backups:** backups contêm dados pessoais e seguem a mesma
  política de segurança e LGPD. Após o prazo de retenção devem ser descartados
  de forma segura. Se um backup antigo for restaurado, pedidos de exclusão/
  anonimização já atendidos devem ser reaplicados antes de voltar ao ar.
- **Nunca versionar backups:** `.data/` e `.env*` estão no `.gitignore`;
  dumps e relatórios ficam fora do repositório.

## Recuperação (procedimento)

1. **Conter e avaliar:** em caso de incidente, interromper escritas/rotacionar
   segredos se houver suspeita de vazamento e registrar o incidente conforme
   [`RETENCAO-LGPD.md`](./RETENCAO-LGPD.md).
2. **Escolher o ponto de restauração:** usar o backup automático/PITR ou o
   dump lógico mais recente que anteceda a falha. Verificar integridade
   (tamanho e SHA-256 quando registrado).
3. **Restaurar em ambiente isolado primeiro:** criar um banco novo (ou projeto
   Supabase de restauração) e restaurar nele; nunca sobrescrever o banco de
   produção em primeiro lugar. Para dump custom:
   `pg_restore --no-owner --no-privileges --exit-on-error --dbname="$DESTINO" backup.dump`.
4. **Validar o banco restaurado:** aplicar/verificar migrations
   (`npm run db:deploy` ou `prisma migrate status`), conferir contagens das
   tabelas, migrations aplicadas e triggers append-only (`audit_logs` e
   `form_versions`). Rodar um teste de fumaça com dados fictícios: login,
   painel, CRM, formulário público, upload/download e auditoria.
5. **Validar storage:** se o bucket também foi afetado, restaurar/sincronizar os
   objetos para o bucket privado e conferir que `storageKey` de arquivos
   `CONFIRMADO` existem e que downloads continuam exigindo sessão/organização.
6. **Trocar para o ambiente restaurado:** atualizar `DATABASE_URL`/`DIRECT_URL`
   e credenciais do storage no provedor, fazer novo deploy e acompanhar logs
   (sem PII). Em incidente de segurança, invalidar sessões e rotacionar
   `BETTER_AUTH_SECRET`, `RATE_LIMIT_SALT` e chaves do storage.
7. **Registrar evidências:** data/hora, backup usado, responsável, validações e
   eventuais perdas entre o último backup e o incidente. Repetir o ensaio
   periodicamente (no mínimo antes do piloto com dados reais e depois de
   mudanças de schema/infraestrutura).

## Ensaio de restauração local

O comando `npm run db:restore-drill` (`scripts/db-restore-drill.mjs`) executa um
ciclo completo sem tocar no piloto/produção:

- exige `DATABASE_URL` local (recusa qualquer host que não seja
  `localhost`/`127.0.0.1`/`::1`, sem imprimir credenciais);
- usa o container Docker `jusscale-postgres` para rodar
  `pg_dump --format=custom --no-owner --no-privileges` e salvar o arquivo em
  `.data/backups/<banco>-<timestamp>.dump`;
- cria um banco novo `jusscale_restore_verify_<timestamp>` (nunca apaga nem
  sobrescreve bancos);
- restaura com `pg_restore --no-owner --no-privileges --exit-on-error`;
- compara origem × restauração: lista e contagem de linhas de todas as tabelas
  públicas, migrations concluídas em `_prisma_migrations` e definições dos
  triggers (incluindo os triggers append-only);
- grava um relatório JSON em `.data/backups/` e falha com código de saída 1 se
  qualquer comparação divergir.

Pré-requisito local: `docker compose up -d` e `.env` apontando para o banco
local (validar com `npm run db:target`).

### Evidência do ensaio (28/12/2026)

| Item                     | Resultado                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------- |
| Comando                  | `npm run db:restore-drill`                                                             |
| Origem                   | `localhost:5432/jusscale` (banco local de desenvolvimento)                             |
| Backup                   | `.data/backups/jusscale-20261228t162513z.dump` (685.504 bytes)                         |
| SHA-256 do dump          | `d0e755c3cbc03a90cccf3dbabd218517a3d0c6ef28a3af2703ab60c1aa218e00`                     |
| Banco de verificação     | `jusscale_restore_verify_20261228t162513z` (preservado, nada foi apagado)              |
| Tabelas                  | 16, iguais à origem                                                                    |
| Linhas                   | 17.317, iguais à origem                                                                |
| Migrations concluídas    | 11, iguais à origem                                                                    |
| Triggers (com definição) | 4, iguais à origem                                                                     |
| Resultado                | **OK — restauração verificada com sucesso**                                            |
| Guarda de ambiente       | Execução com `DATABASE_URL` remota foi recusada antes de qualquer conexão Docker/banco |

Limite desta evidência: o ensaio foi executado no PostgreSQL local. O primeiro
piloto com dados reais deve agendar também um ensaio de restauração no
Supabase (backup/PITR + bucket), com credenciais autorizadas e janela
combinada, seguindo o procedimento acima.
