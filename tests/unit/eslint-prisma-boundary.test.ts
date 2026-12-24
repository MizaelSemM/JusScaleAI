import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const eslint = new ESLint({ cwd: root });

const prismaImportSample = `import { prismaBase } from "@/lib/prisma";\nexport const db = prismaBase;\n`;

async function prismaBoundaryMessages(relativeFilePath: string, code: string) {
  const results = await eslint.lintText(code, {
    filePath: path.join(root, relativeFilePath),
    warnIgnored: false,
  });

  return results.flatMap((result) =>
    result.messages.filter(
      (message) => message.ruleId === "no-restricted-imports",
    ),
  );
}

describe("P-12 — fronteira de importação de prismaBase no ESLint", () => {
  it("bloqueia import de @/lib/prisma em novos serviços", async () => {
    const messages = await prismaBoundaryMessages(
      "server/services/novo-servico.ts",
      prismaImportSample,
    );

    expect(messages).toHaveLength(1);
    expect(messages[0]?.severity).toBe(2);
    expect(messages[0]?.message).toContain("tenantDb()");
  });

  it("bloqueia import de @/lib/prisma em Server Actions e componentes", async () => {
    const actionMessages = await prismaBoundaryMessages(
      "app/(app)/dashboard/actions.ts",
      `"use server";\n${prismaImportSample}`,
    );
    const componentMessages = await prismaBoundaryMessages(
      "components/novo-componente.tsx",
      prismaImportSample,
    );

    expect(actionMessages).toHaveLength(1);
    expect(componentMessages).toHaveLength(1);
  });

  it("bloqueia também import relativo para lib/prisma fora do allowlist", async () => {
    const messages = await prismaBoundaryMessages(
      "server/services/novo-servico.ts",
      `import { prismaBase } from "../lib/prisma";\nexport const db = prismaBase;\n`,
    );

    expect(messages).toHaveLength(1);
  });

  it("libera somente public-links.ts entre os módulos de coleta pública", async () => {
    const allowed = await prismaBoundaryMessages(
      "server/services/public-links.ts",
      prismaImportSample,
    );
    expect(allowed).toHaveLength(0);

    for (const other of [
      "server/services/collection-links.ts",
      "server/services/public-submissions.ts",
      "server/services/responses.ts",
      "app/c/[token]/page.tsx",
      "app/c/[token]/actions.ts",
      "app/api/arquivos/[fileId]/route.ts",
    ]) {
      const messages = await prismaBoundaryMessages(other, prismaImportSample);
      expect(messages, other).toHaveLength(1);
      expect(messages[0]?.message).toContain("tenantDb()");
    }
  });

  it("permite import nos arquivos do allowlist mínimo", async () => {
    const allowedPaths = [
      "lib/prisma.ts",
      "lib/session.ts",
      "lib/auth.ts",
      "lib/tenant-prisma.ts",
      "server/services/signup.ts",
      // Tarefa 007: única exceção pública, resolução de tokenHash -> tenant.
      "server/services/public-links.ts",
      "prisma/seed.ts",
      "prisma.config.ts",
      "tests/integration/tenant-isolation.test.ts",
      "tests/integration/tenant-nested.test.ts",
    ];

    for (const allowedPath of allowedPaths) {
      const messages = await prismaBoundaryMessages(
        allowedPath,
        prismaImportSample,
      );
      expect(messages, allowedPath).toHaveLength(0);
    }
  });
});
