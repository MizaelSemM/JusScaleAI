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
