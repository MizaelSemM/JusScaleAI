import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    ignores: ["lib/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          property: "$queryRaw",
          message:
            "SQL cru é proibido fora de lib/. Use tenantDb() para dados de escritório.",
        },
        {
          property: "$queryRawUnsafe",
          message:
            "SQL cru é proibido fora de lib/. Use tenantDb() para dados de escritório.",
        },
        {
          property: "$queryRawTyped",
          message:
            "SQL cru é proibido fora de lib/. Use tenantDb() para dados de escritório.",
        },
        {
          property: "$executeRaw",
          message:
            "SQL cru é proibido fora de lib/. Use tenantDb() para dados de escritório.",
        },
        {
          property: "$executeRawUnsafe",
          message:
            "SQL cru é proibido fora de lib/. Use tenantDb() para dados de escritório.",
        },
      ],
    },
  },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    ignores: [
      "lib/prisma.ts",
      "lib/auth.ts",
      "lib/tenant-prisma.ts",
      "lib/session.ts",
      "server/services/signup.ts",
      // Tarefa 007: único módulo público que resolve tokenHash -> organizationId
      // fora de contexto autenticado. Nenhum outro código público usa prismaBase.
      "server/services/public-links.ts",
      "prisma/seed.ts",
      "prisma.config.ts",
      "tests/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/lib/prisma",
                "@/lib/prisma/*",
                "**/lib/prisma",
                "**/lib/prisma/*",
                "./prisma",
                "../prisma",
              ],
              message:
                "Acesso a prismaBase é restrito ao allowlist de sistema/infraestrutura. Use tenantDb() em serviços e Server Actions.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "lib/generated/**",
  ]),
]);

export default eslintConfig;
