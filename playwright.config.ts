import "dotenv/config";
import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { assertSafeE2eDatabaseEnv } from "./tests/helpers/e2e-db";

const runId = process.env.E2E_RUN_ID || `${Date.now()}-${process.pid}`;
const runDir =
  process.env.E2E_RUN_DIR || path.join(os.tmpdir(), `jusscale-e2e-${runId}`);
const port = Number(process.env.E2E_PORT || 3100);
const baseURL = `http://localhost:${port}`;
const serverLog = path.join(runDir, "server.log");
const storageDir = path.join(runDir, "storage");
const resendApiKey =
  process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0
    ? process.env.RESEND_API_KEY
    : "re_e2e_local_placeholder";

// Falha antes de subir o servidor se o banco E2E não for dedicado.
const e2eDatabaseUrl = assertSafeE2eDatabaseEnv();

// Compartilhados com os workers de teste (helpers de banco/log/storage) e com
// o wrapper que inicia o servidor de produção local.
process.env.E2E_RUN_ID = runId;
process.env.E2E_RUN_DIR = runDir;
process.env.E2E_PORT = String(port);
process.env.E2E_BASE_URL = baseURL;
process.env.E2E_SERVER_LOG = serverLog;
process.env.E2E_FILE_STORAGE = "1";
process.env.E2E_FILE_STORAGE_DIR = storageDir;
process.env.BETTER_AUTH_URL = baseURL;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  globalTeardown: "./tests/helpers/e2e-global-teardown.ts",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      NODE_ENV: "production",
      // DATABASE_URL/DIRECT_URL ficam com os valores da aplicação aqui para o
      // e2e-server validar o isolamento; o wrapper troca para E2E_DATABASE_URL
      // apenas no processo filho do Next.
      E2E_DATABASE_URL: e2eDatabaseUrl,
      BETTER_AUTH_URL: baseURL,
      RESEND_API_KEY: resendApiKey,
      E2E_FILE_STORAGE: "1",
      E2E_FILE_STORAGE_DIR: storageDir,
      E2E_PORT: String(port),
      E2E_RUN_ID: runId,
      E2E_SERVER_LOG: serverLog,
    },
  },
});
