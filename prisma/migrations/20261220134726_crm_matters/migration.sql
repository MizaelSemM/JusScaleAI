-- CreateEnum
CREATE TYPE "matter_status" AS ENUM ('ABERTO', 'EM_ANDAMENTO', 'AGUARDANDO_CLIENTE', 'CONCLUIDO', 'ARQUIVADO');

-- CreateTable
CREATE TABLE "matters" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area" TEXT,
    "status" "matter_status" NOT NULL DEFAULT 'ABERTO',
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "matters_organization_id_client_id_idx" ON "matters"("organization_id", "client_id");

-- CreateIndex
CREATE INDEX "matters_organization_id_status_idx" ON "matters"("organization_id", "status");

-- AddForeignKey
ALTER TABLE "matters" ADD CONSTRAINT "matters_client_id_organization_id_fkey" FOREIGN KEY ("client_id", "organization_id") REFERENCES "clients"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
