import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const EXEMPT_MODELS = new Set([
  "User",
  "Organization",
  "Membership",
  "Session",
  "Account",
  "Verification",
  // Tarefa 009: contador global de rate limit (sem tenant antes do token).
  "RateLimitCounter",
]);

type ParsedField = {
  name: string;
  dbName: string;
};

type ParsedModel = {
  name: string;
  fields: ParsedField[];
};

function parseModels(schema: string): ParsedModel[] {
  const withoutComments = schema
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

  const models: ParsedModel[] = [];
  const modelRegex = /\bmodel\s+(\w+)\s*\{([\s\S]*?)\}/g;

  for (const match of withoutComments.matchAll(modelRegex)) {
    const [, modelName, body] = match;
    if (!modelName || !body) {
      continue;
    }

    const fields: ParsedField[] = [];

    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("@@")) {
        continue;
      }

      const fieldMatch = /^(\w+)\s+[\s\S]+$/.exec(line);
      if (!fieldMatch?.[1]) {
        continue;
      }

      const mapMatch = /@map\(\s*"([^"]+)"\s*\)/.exec(line);
      fields.push({
        name: fieldMatch[1],
        dbName: mapMatch?.[1] ?? fieldMatch[1],
      });
    }

    models.push({ name: modelName, fields });
  }

  return models;
}

function findModelsMissingOrganizationId(schema: string): string[] {
  return parseModels(schema)
    .filter((model) => !EXEMPT_MODELS.has(model.name))
    .filter(
      (model) =>
        !model.fields.some(
          (field) =>
            field.name === "organizationId" &&
            field.dbName === "organization_id",
        ),
    )
    .map((model) => model.name);
}

describe("estrutura multi-tenant do schema Prisma", () => {
  it("todo model fora das exceções tem organizationId mapeado para organization_id", () => {
    const schema = readFileSync(
      new URL("../../prisma/schema.prisma", import.meta.url),
      "utf8",
    );
    const models = parseModels(schema);

    expect(models.map((model) => model.name)).toEqual(
      expect.arrayContaining([
        "User",
        "Organization",
        "Membership",
        "Session",
        "Account",
        "Verification",
        "Client",
        "Matter",
        "Form",
        "FormVersion",
        "CollectionLink",
        "FormResponse",
        "UploadedFile",
        "AuditLog",
      ]),
    );

    const missingModels = findModelsMissingOrganizationId(schema);
    expect(
      missingModels,
      `Models sem organization_id: ${missingModels.join(", ")}`,
    ).toEqual([]);
  });

  it("detecta model sem organization_id", () => {
    const schema = `
      model ClienteInvalido {
        id             String @id
        name           String
        organizationId String @map("org_id")
      }
    `;

    expect(findModelsMissingOrganizationId(schema)).toEqual([
      "ClienteInvalido",
    ]);
  });

  it("detecta model com organization_id sem o mapeamento esperado", () => {
    const schema = `
      model Direto {
        id             String @id
        organization_id String
      }

      model Mapeado {
        id             String @id
        organizationId String @map("organization_id")
      }

      model User {
        id String @id
      }
    `;

    expect(findModelsMissingOrganizationId(schema)).toEqual(["Direto"]);
  });
});
