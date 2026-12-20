import { describe, expect, it } from "vitest";
import {
  assertSafeTenantOperation,
  getRelationFields,
  NestedTenantWriteError,
  OrganizationReassignmentError,
  readRuntimeDataModel,
  TenantRelationMetadataError,
  UnsupportedTenantRelationFilterError,
  type RuntimeDataModel,
} from "@/lib/tenant-relations";

const runtimeDataModel: RuntimeDataModel = {
  models: {
    Document: {
      fields: [
        { name: "id", kind: "scalar", type: "String" },
        { name: "organizationId", kind: "scalar", type: "String" },
        { name: "title", kind: "scalar", type: "String" },
        { name: "content", kind: "scalar", type: "Json" },
        { name: "create", kind: "scalar", type: "String" },
        { name: "status", kind: "enum", type: "Status" },
        {
          name: "owner",
          kind: "object",
          type: "User",
          relationName: "DocumentToUser",
        },
        {
          name: "organization",
          kind: "object",
          type: "Organization",
          relationName: "DocumentToOrganization",
        },
        {
          name: "tags",
          kind: "object",
          type: "Tag",
          relationName: "DocumentTags",
        },
      ],
    },
    Legacy: {
      fields: [
        {
          name: "legacyRelation",
          kind: "scalar",
          relationName: "LegacyRelation",
        },
      ],
    },
    BrokenKind: {
      fields: [{ name: "weird", kind: "mystery", type: "String" }],
    },
    BrokenField: {
      fields: [{ kind: "scalar", type: "String" }],
    },
  },
};

const baseArgs = {
  runtimeDataModel,
  model: "Document",
  operation: "update",
};

const nestedWritePayloads: Array<[string, unknown]> = [
  ["create", { create: { title: "novo" } }],
  ["createMany", { createMany: { data: [{ title: "novo" }] } }],
  ["update", { update: { title: "alterado" } }],
  ["updateMany", { updateMany: { where: {}, data: { title: "alterado" } } }],
  ["delete", { delete: true }],
  ["deleteMany", { deleteMany: true }],
  ["connect", { connect: { id: "doc-1" } }],
  [
    "connectOrCreate",
    { connectOrCreate: { where: { id: "doc-1" }, create: { title: "novo" } } },
  ],
  ["set", { set: [{ id: "doc-1" }] }],
  [
    "upsert",
    { upsert: { create: { title: "novo" }, update: { title: "alterado" } } },
  ],
  ["disconnect", { disconnect: true }],
];

describe("lib/tenant-relations", () => {
  it("lê os metadados do client Prisma direto e do client original", () => {
    expect(readRuntimeDataModel({ _runtimeDataModel: runtimeDataModel })).toBe(
      runtimeDataModel,
    );
    expect(
      readRuntimeDataModel({
        _originalClient: { _runtimeDataModel: runtimeDataModel },
      }),
    ).toBe(runtimeDataModel);
    expect(readRuntimeDataModel(null)).toBeNull();
    expect(readRuntimeDataModel({})).toBeNull();
    expect(
      readRuntimeDataModel({ _runtimeDataModel: { models: "inválido" } }),
    ).toBeNull();
  });

  it("identifica apenas fields de relação reais via metadados do Prisma", () => {
    expect([...getRelationFields(runtimeDataModel, "Document")]).toEqual([
      "owner",
      "organization",
      "tags",
    ]);
    expect([...getRelationFields(runtimeDataModel, "Legacy")]).toEqual([
      "legacyRelation",
    ]);
  });

  it("bloqueia explicitamente quando metadados estão ausentes ou inválidos", () => {
    expect(() => getRelationFields(null, "Document")).toThrow(
      TenantRelationMetadataError,
    );
    expect(() => getRelationFields({}, "Document")).toThrow(
      TenantRelationMetadataError,
    );
    expect(() =>
      getRelationFields(runtimeDataModel, "ModelInexistente"),
    ).toThrow(TenantRelationMetadataError);
    expect(() => getRelationFields(runtimeDataModel, "BrokenKind")).toThrow(
      TenantRelationMetadataError,
    );
    expect(() => getRelationFields(runtimeDataModel, "BrokenField")).toThrow(
      TenantRelationMetadataError,
    );
    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        runtimeDataModel: null,
        data: { title: "ok" },
      }),
    ).toThrow(TenantRelationMetadataError);
  });

  it("não interpreta campos JSON nem objetos escalares como nested writes", () => {
    const nestedJsonObject = Object.fromEntries(
      nestedWritePayloads.map(([key]) => [key, { qualquer: "conteúdo" }]),
    );

    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "create",
        data: {
          title: "Documento",
          create: "valor escalar comum",
          content: nestedJsonObject,
        },
      }),
    ).not.toThrow();

    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        data: {
          title: { create: { nested: true } },
        },
      }),
    ).not.toThrow();
  });

  it("bloqueia cada tipo de nested write em relation real no data", () => {
    for (const [nome, payload] of nestedWritePayloads) {
      let error: unknown;
      try {
        assertSafeTenantOperation({
          ...baseArgs,
          data: { tags: payload },
        });
      } catch (caught) {
        error = caught;
      }

      expect(error, nome).toBeInstanceOf(NestedTenantWriteError);
      expect(error).toMatchObject({
        model: "Document",
        relation: "tags",
        operation: "update",
        field: "data",
      });
      expect((error as Error).message).toContain("tags");
    }
  });

  it("bloqueia relação organization com erro específico de alteração de vínculo", () => {
    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "create",
        data: {
          organization: { connect: { id: "org-2" } },
        },
      }),
    ).toThrow(OrganizationReassignmentError);

    try {
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "update",
        data: {
          organization: {
            connectOrCreate: {
              where: { id: "org-2" },
              create: { name: "Outra" },
            },
          },
        },
      });
    } catch (error) {
      expect(error).toBeInstanceOf(NestedTenantWriteError);
      expect(error).toBeInstanceOf(OrganizationReassignmentError);
      expect((error as OrganizationReassignmentError).relation).toBe(
        "organization",
      );
      expect((error as Error).name).toBe("OrganizationReassignmentError");
    }
  });

  it("bloqueia nested write em array de createMany, create e update de upsert", () => {
    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        model: "Document",
        operation: "createMany",
        data: [
          { title: "ok" },
          { title: "ruim", owner: { connect: { id: "user-2" } } },
        ],
      }),
    ).toThrow(NestedTenantWriteError);

    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "upsert",
        create: {
          title: "novo",
          tags: { connect: { id: "tag-1" } },
        },
      }),
    ).toThrow(NestedTenantWriteError);

    try {
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "upsert",
        update: {
          owner: { update: { name: "Alterado" } },
        },
      });
    } catch (error) {
      expect(error).toBeInstanceOf(NestedTenantWriteError);
      expect((error as NestedTenantWriteError).field).toBe("update");
    }
  });

  it("bloqueia filtros por relação reais no where, inclusive em AND/OR/NOT", () => {
    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "findMany",
        where: { owner: { is: { id: "user-2" } } },
      }),
    ).toThrow(UnsupportedTenantRelationFilterError);

    for (const combinator of ["AND", "OR", "NOT"] as const) {
      expect(() =>
        assertSafeTenantOperation({
          ...baseArgs,
          operation: "findMany",
          where: {
            [combinator]: [{ organization: { id: "org-2" } }],
          },
        }),
      ).toThrow(UnsupportedTenantRelationFilterError);
    }
  });

  it("permite where e data apenas com campos escalares, JSON e enum", () => {
    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "findMany",
        where: {
          organizationId: "org-1",
          title: { contains: "contrato" },
          status: "ATIVO",
          AND: [{ content: { path: ["create"], equals: "x" } }],
        },
      }),
    ).not.toThrow();

    expect(() =>
      assertSafeTenantOperation({
        ...baseArgs,
        operation: "create",
        data: {
          title: "Documento",
          organizationId: "org-1",
          create: "campo escalar",
          content: { connect: true, update: true },
        },
      }),
    ).not.toThrow();
  });
});
