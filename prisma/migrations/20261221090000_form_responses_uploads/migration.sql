-- Auditoria pública (submission.received) tem ator nulo; ações autenticadas
-- continuam gravando o usuário da sessão.
ALTER TABLE "audit_logs" ALTER COLUMN "actor_user_id" DROP NOT NULL;

-- CreateEnum
CREATE TYPE "uploaded_file_status" AS ENUM ('PENDENTE', 'CONFIRMADO');

-- CreateEnum
CREATE TYPE "uploaded_file_scan_status" AS ENUM ('NAO_VERIFICADO', 'LIMPO', 'INFECTADO');

-- CreateTable
CREATE TABLE "form_responses" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "collection_link_id" TEXT NOT NULL,
    "matter_id" TEXT NOT NULL,
    "form_version_id" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submission_key_hash" TEXT NOT NULL,

    CONSTRAINT "form_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uploaded_files" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "collection_link_id" TEXT NOT NULL,
    "response_id" TEXT,
    "field_id" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "status" "uploaded_file_status" NOT NULL DEFAULT 'PENDENTE',
    "scan_status" "uploaded_file_scan_status" NOT NULL DEFAULT 'NAO_VERIFICADO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(3),

    CONSTRAINT "uploaded_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "form_responses_collection_link_id_key" ON "form_responses"("collection_link_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_responses_submission_key_hash_key" ON "form_responses"("submission_key_hash");

-- CreateIndex
CREATE UNIQUE INDEX "form_responses_id_organization_id_key" ON "form_responses"("id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_responses_collection_link_id_organization_id_key" ON "form_responses"("collection_link_id", "organization_id");

-- CreateIndex
CREATE INDEX "form_responses_organization_id_matter_id_idx" ON "form_responses"("organization_id", "matter_id");

-- CreateIndex
CREATE UNIQUE INDEX "uploaded_files_storage_key_key" ON "uploaded_files"("storage_key");

-- CreateIndex
CREATE INDEX "uploaded_files_organization_id_status_created_at_idx" ON "uploaded_files"("organization_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "uploaded_files_organization_id_collection_link_id_idx" ON "uploaded_files"("organization_id", "collection_link_id");

-- CreateIndex
CREATE INDEX "uploaded_files_organization_id_response_id_idx" ON "uploaded_files"("organization_id", "response_id");

-- CreateIndex
CREATE INDEX "uploaded_files_organization_id_field_id_idx" ON "uploaded_files"("organization_id", "field_id");

-- AddForeignKey
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_collection_link_id_organization_id_fkey" FOREIGN KEY ("collection_link_id", "organization_id") REFERENCES "collection_links"("collection_link_id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_matter_id_organization_id_fkey" FOREIGN KEY ("matter_id", "organization_id") REFERENCES "atendimentos"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form_responses" ADD CONSTRAINT "form_responses_form_version_id_organization_id_fkey" FOREIGN KEY ("form_version_id", "organization_id") REFERENCES "form_versions"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uploaded_files" ADD CONSTRAINT "uploaded_files_collection_link_id_organization_id_fkey" FOREIGN KEY ("collection_link_id", "organization_id") REFERENCES "collection_links"("collection_link_id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "uploaded_files" ADD CONSTRAINT "uploaded_files_response_id_organization_id_fkey" FOREIGN KEY ("response_id", "organization_id") REFERENCES "form_responses"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
