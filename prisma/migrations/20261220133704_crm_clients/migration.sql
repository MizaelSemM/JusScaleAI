-- CreateEnum
CREATE TYPE "client_person_type" AS ENUM ('FISICA', 'JURIDICA');

-- AlterTable
ALTER TABLE "clients"
ADD COLUMN "person_type" "client_person_type" NOT NULL DEFAULT 'FISICA',
ADD COLUMN "email" TEXT,
ADD COLUMN "phone" TEXT,
ADD COLUMN "document" TEXT,
ADD COLUMN "notes" TEXT,
ADD COLUMN "archived_at" TIMESTAMP(3),
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "clients" ALTER COLUMN "person_type" DROP DEFAULT;
ALTER TABLE "clients" ALTER COLUMN "updated_at" DROP DEFAULT;

-- DropIndex
DROP INDEX "clients_organization_id_idx";

-- CreateIndex
CREATE UNIQUE INDEX "clients_id_organization_id_key" ON "clients"("id", "organization_id");
CREATE UNIQUE INDEX "clients_organization_id_document_key" ON "clients"("organization_id", "document");
CREATE INDEX "clients_organization_id_name_idx" ON "clients"("organization_id", "name");
CREATE INDEX "clients_organization_id_archived_at_idx" ON "clients"("organization_id", "archived_at");
