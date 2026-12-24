-- CreateEnum
CREATE TYPE "form_status" AS ENUM ('RASCUNHO', 'PUBLICADO', 'ARQUIVADO');

-- CreateTable
CREATE TABLE "forms" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "area" TEXT,
    "status" "form_status" NOT NULL DEFAULT 'RASCUNHO',
    "current_version" INTEGER NOT NULL DEFAULT 0,
    "draft_definition" JSONB NOT NULL,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form_versions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "form_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "form_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "forms_id_organization_id_key" ON "forms"("id", "organization_id");

-- CreateIndex
CREATE INDEX "forms_organization_id_status_idx" ON "forms"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "form_versions_id_organization_id_key" ON "form_versions"("id", "organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "form_versions_form_id_version_key" ON "form_versions"("form_id", "version");

-- CreateIndex
CREATE INDEX "form_versions_organization_id_form_id_idx" ON "form_versions"("organization_id", "form_id");

-- AddForeignKey
ALTER TABLE "form_versions" ADD CONSTRAINT "form_versions_form_id_organization_id_fkey" FOREIGN KEY ("form_id", "organization_id") REFERENCES "forms"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Versões publicadas são imutáveis no próprio banco: UPDATE, DELETE e TRUNCATE
-- são bloqueados. O rascunho fica em forms.draft_definition; apenas publicar cria
-- uma nova linha em form_versions. Retenção/expurgo (tarefa 020) exigirá
-- mecanismo explícito em migration, pois não há remoção comum prevista.
CREATE OR REPLACE FUNCTION "prevent_form_version_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'form_versions é imutável: % não é permitido', TG_OP
        USING ERRCODE = 'P0001';
END;
$$;

CREATE TRIGGER "form_versions_no_update_delete"
BEFORE UPDATE OR DELETE ON "form_versions"
FOR EACH ROW EXECUTE FUNCTION "prevent_form_version_mutation"();

CREATE TRIGGER "form_versions_no_truncate"
BEFORE TRUNCATE ON "form_versions"
FOR EACH STATEMENT EXECUTE FUNCTION "prevent_form_version_mutation"();
