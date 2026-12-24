-- Contadores globais de rate limit da superfície pública. O IP nunca é
-- persistido em claro: a coluna key_hash recebe apenas HMAC-SHA256 do IP
-- normalizado com sal rotativo derivado de RATE_LIMIT_SALT.
CREATE TABLE "rate_limit_counters" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limit_counters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rate_limit_counters_scope_key_hash_window_start_key" ON "rate_limit_counters"("scope", "key_hash", "window_start");

-- CreateIndex
CREATE INDEX "rate_limit_counters_expires_at_idx" ON "rate_limit_counters"("expires_at");
