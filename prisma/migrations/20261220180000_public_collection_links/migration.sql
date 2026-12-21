-- Adiciona unique constraint composto em atendimentos(id, organization_id)
-- necessário para viabilizar FK composta de CollectionLink -> Matter.
ALTER TABLE "atendimentos"
  ADD CONSTRAINT "atendimentos_id_organization_id_key" UNIQUE ("id", "organization_id");

-- CreateEnum
CREATE TYPE "collection_link_status" AS ENUM ('ATIVO', 'EXPIRADO', 'REVOGADO');

-- CreateTable
CREATE TABLE "collection_links" (
    "collection_link_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "matter_id" TEXT NOT NULL,
    "form_version_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "status" "collection_link_status" NOT NULL DEFAULT 'ATIVO',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_by_user_id" TEXT NOT NULL,
    "last_accessed_at" TIMESTAMP(3),
    "access_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "collection_links_pkey" PRIMARY KEY ("collection_link_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "collection_links_collection_link_id_organization_id_key" ON "collection_links"("collection_link_id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "collection_links_token_hash_key" ON "collection_links"("token_hash");

-- CreateIndex
CREATE INDEX "collection_links_organization_id_matter_id_idx" ON "collection_links"("organization_id", "matter_id");

-- CreateIndex
CREATE INDEX "collection_links_organization_id_expires_at_idx" ON "collection_links"("organization_id", "expires_at");

-- AddForeignKey
ALTER TABLE "collection_links" ADD CONSTRAINT "collection_links_matter_id_organization_id_fkey" FOREIGN KEY ("matter_id", "organization_id") REFERENCES "atendimentos"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection_links" ADD CONSTRAINT "collection_links_form_version_id_organization_id_fkey" FOREIGN KEY ("form_version_id", "organization_id") REFERENCES "form_versions"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- O status EXPIRADO é derivado (expiresAt < agora) e REVOGADO é setado manualmente.
-- A expiração/revogação é feita por update do serviço, nunca por exclusão direta
-- de links ativos em produção. Retenção/expurgo fica para a tarefa 020.
