-- Renomeia a tabela criada em 20261220134726_crm_matters para o nome de domínio
-- em pt-BR (atendimentos), preservando dados, índices e constraints já existentes.
ALTER TABLE "matters" RENAME TO "atendimentos";

ALTER TABLE "atendimentos" RENAME CONSTRAINT "matters_pkey" TO "atendimentos_pkey";

ALTER INDEX "matters_organization_id_client_id_idx" RENAME TO "atendimentos_organization_id_client_id_idx";

ALTER INDEX "matters_organization_id_status_idx" RENAME TO "atendimentos_organization_id_status_idx";

ALTER TABLE "atendimentos" RENAME CONSTRAINT "matters_client_id_organization_id_fkey" TO "atendimentos_client_id_organization_id_fkey";
