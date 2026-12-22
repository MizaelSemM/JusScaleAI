import { describe, expect, it } from "vitest";
import { diffChangedFields } from "@/lib/audit";
import { listAuditLogsSchema, recordAuditSchema } from "@/lib/schemas/audit";

describe("lib/audit — diffChangedFields", () => {
  it("retorna todos os campos definidos na criação, sem valores", () => {
    const changed = diffChangedFields(null, {
      name: "Maria Silva",
      email: "maria@exemplo.com",
      notes: null,
      ignored: undefined,
    });

    expect(changed).toEqual(["email", "name", "notes"]);
    expect(changed.join(",")).not.toContain("Maria");
    expect(changed.join(",")).not.toContain("maria@exemplo.com");
  });

  it("lista somente chaves realmente alteradas em ordem determinística", () => {
    const before = {
      title: "Contrato",
      description: "Original",
      area: null,
      updatedAt: new Date("2026-12-20T10:00:00.000Z"),
    };
    const after = {
      title: "Contrato",
      description: "Atualizado",
      area: null,
      updatedAt: new Date("2026-12-20T10:00:00.000Z"),
    };

    expect(diffChangedFields(before, after)).toEqual(["description"]);
  });

  it("compara Dates por instante e detecta mudanças de data", () => {
    const before = {
      status: "ABERTO",
      closedAt: new Date("2026-12-20T10:00:00.000Z"),
    };
    const sameDate = {
      status: "ABERTO",
      closedAt: new Date("2026-12-20T10:00:00.000Z"),
    };
    const differentDate = {
      status: "CONCLUIDO",
      closedAt: new Date("2026-12-20T11:00:00.000Z"),
    };

    expect(diffChangedFields(before, sameDate)).toEqual([]);
    expect(diffChangedFields(before, differentDate)).toEqual([
      "closedAt",
      "status",
    ]);
  });
});

describe("schema de auditoria — recordAuditSchema", () => {
  it("aceita registro válido de cliente e aplica default de changedFields", () => {
    const parsed = recordAuditSchema.parse({
      entityType: "client",
      entityId: " client-1 ",
      action: "client.created",
      changedFields: ["name", "email"],
    });

    expect(parsed).toEqual({
      entityType: "client",
      entityId: "client-1",
      action: "client.created",
      changedFields: ["name", "email"],
      metadata: undefined,
      requestId: undefined,
    });

    expect(
      recordAuditSchema.parse({
        entityType: "client",
        entityId: "client-1",
        action: "client.archived",
      }).changedFields,
    ).toEqual([]);
  });

  it("aceita ações de link de coleta somente com campos permitidos", () => {
    const created = recordAuditSchema.parse({
      entityType: "collection_link",
      entityId: "link-1",
      action: "collection_link.created",
      changedFields: ["matterId", "formVersionId", "expiresAt"],
    });

    expect(created.changedFields).toEqual([
      "matterId",
      "formVersionId",
      "expiresAt",
    ]);
    expect(created.metadata).toBeUndefined();

    expect(
      recordAuditSchema.safeParse({
        entityType: "collection_link",
        entityId: "link-1",
        action: "collection_link.revoked",
        changedFields: ["status"],
      }).success,
    ).toBe(true);

    expect(
      recordAuditSchema.safeParse({
        entityType: "collection_link",
        entityId: "link-1",
        action: "collection_link.created",
        changedFields: ["tokenHash", "token"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "collection_link",
        entityId: "link-1",
        action: "form.created",
        changedFields: ["name"],
      }).success,
    ).toBe(false);
  });

  it("aceita eventos públicos de resposta e download somente sem campos/metadados", () => {
    const submission = recordAuditSchema.parse({
      entityType: "submission",
      entityId: "response-1",
      action: "submission.received",
    });
    expect(submission.changedFields).toEqual([]);
    expect(submission.metadata).toBeUndefined();

    expect(
      recordAuditSchema.safeParse({
        entityType: "submission",
        entityId: "response-1",
        action: "submission.received",
        changedFields: ["answers"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "submission",
        entityId: "response-1",
        action: "submission.received",
        metadata: { fromStatus: "ABERTO", toStatus: "EM_ANDAMENTO" },
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "file",
        entityId: "file-1",
        action: "file.downloaded",
      }).success,
    ).toBe(true);

    expect(
      recordAuditSchema.safeParse({
        entityType: "file",
        entityId: "file-1",
        action: "file.downloaded",
        changedFields: ["originalName"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "file",
        entityId: "file-1",
        action: "submission.received",
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "submission",
        entityId: "response-1",
        action: "file.downloaded",
      }).success,
    ).toBe(false);
  });

  it("aceita status_changed com metadados de status válidos", () => {
    const parsed = recordAuditSchema.parse({
      entityType: "matter",
      entityId: "matter-1",
      action: "matter.status_changed",
      changedFields: ["status", "closedAt"],
      metadata: { fromStatus: "EM_ANDAMENTO", toStatus: "CONCLUIDO" },
      requestId: "req-2026.12:01",
    });

    expect(parsed.metadata).toEqual({
      fromStatus: "EM_ANDAMENTO",
      toStatus: "CONCLUIDO",
    });
    expect(parsed.requestId).toBe("req-2026.12:01");
  });

  it("aceita ações de formulário somente com campos de cabeçalho", () => {
    const parsed = recordAuditSchema.parse({
      entityType: "form",
      entityId: "form-1",
      action: "form.updated",
      changedFields: ["name", "description", "area", "status"],
    });

    expect(parsed.changedFields).toEqual([
      "name",
      "description",
      "area",
      "status",
    ]);
    expect(parsed.metadata).toBeUndefined();

    expect(
      recordAuditSchema.safeParse({
        entityType: "form",
        entityId: "form-1",
        action: "form.published",
        changedFields: ["status"],
      }).success,
    ).toBe(true);

    expect(
      recordAuditSchema.safeParse({
        entityType: "form",
        entityId: "form-1",
        action: "form.created",
        changedFields: ["name", "draftDefinition"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "form",
        entityId: "form-1",
        action: "form.archived",
        changedFields: ["status"],
        metadata: { fromStatus: "PUBLICADO", toStatus: "ARQUIVADO" },
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "form",
        entityId: "form-1",
        action: "form.created",
        changedFields: ["name"],
      }).success,
    ).toBe(true);

    expect(
      recordAuditSchema.safeParse({
        entityType: "form",
        entityId: "form-1",
        action: "client.created",
        changedFields: ["name"],
      }).success,
    ).toBe(false);
  });

  it("rejeita valores pessoais disfarçados de campos ou metadados", () => {
    const withValueInFields = recordAuditSchema.safeParse({
      entityType: "client",
      entityId: "client-1",
      action: "client.updated",
      changedFields: ["Maria Silva"],
    });
    expect(withValueInFields.success).toBe(false);

    const withPiiMetadata = recordAuditSchema.safeParse({
      entityType: "matter",
      entityId: "matter-1",
      action: "matter.status_changed",
      changedFields: ["status"],
      metadata: {
        fromStatus: "ABERTO",
        toStatus: "EM_ANDAMENTO",
        email: "maria@exemplo.com",
      },
    });
    expect(withPiiMetadata.success).toBe(false);

    const withMetadataOnClient = recordAuditSchema.safeParse({
      entityType: "client",
      entityId: "client-1",
      action: "client.updated",
      changedFields: ["name"],
      metadata: { fromStatus: "ABERTO", toStatus: "EM_ANDAMENTO" },
    });
    expect(withMetadataOnClient.success).toBe(false);

    const withPiiRequestId = recordAuditSchema.safeParse({
      entityType: "client",
      entityId: "client-1",
      action: "client.created",
      requestId: "Maria Silva",
    });
    expect(withPiiRequestId.success).toBe(false);
  });

  it("rejeita entidade/ação incompatíveis, campos de outra entidade e campos extras", () => {
    expect(
      recordAuditSchema.safeParse({
        entityType: "client",
        entityId: "client-1",
        action: "matter.created",
        changedFields: ["title"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "client",
        entityId: "client-1",
        action: "client.updated",
        changedFields: ["title"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "client",
        entityId: "client-1",
        action: "client.updated",
        changedFields: ["name"],
        organizationId: "org-outra",
        actorUserId: "user-outro",
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "client",
        entityId: "   ",
        action: "client.created",
      }).success,
    ).toBe(false);
  });

  it("exige metadados apenas em status_changed e valida a transição", () => {
    expect(
      recordAuditSchema.safeParse({
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.status_changed",
        changedFields: ["status"],
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.status_changed",
        changedFields: ["status"],
        metadata: { fromStatus: "ABERTO", toStatus: "ABERTO" },
      }).success,
    ).toBe(false);

    expect(
      recordAuditSchema.safeParse({
        entityType: "matter",
        entityId: "matter-1",
        action: "matter.status_changed",
        changedFields: ["status"],
        metadata: { fromStatus: "CONCLUIDO", toStatus: "ABERTO" },
      }).success,
    ).toBe(false);
  });
});

describe("schema de auditoria — listAuditLogsSchema", () => {
  it("aplica defaults tolerantes", () => {
    expect(listAuditLogsSchema.parse({})).toEqual({
      entityType: "all",
      actorUserId: undefined,
      from: undefined,
      to: undefined,
      page: 1,
      pageSize: 10,
    });

    expect(
      listAuditLogsSchema.parse({
        entityType: "desconhecida",
        actorUserId: "   ",
        from: "data-inválida",
        to: "2026-02-31",
        page: "0",
        pageSize: "999",
      }),
    ).toEqual({
      entityType: "all",
      actorUserId: undefined,
      from: undefined,
      to: undefined,
      page: 1,
      pageSize: 10,
    });
  });

  it("interpreta filtros de entidade, ator, período e paginação", () => {
    const parsed = listAuditLogsSchema.parse({
      entityType: "matter",
      actorUserId: "  user-2 ",
      from: "2026-12-01",
      to: "2026-12-20",
      page: "2",
      pageSize: "5",
    });

    expect(parsed.entityType).toBe("matter");
    expect(parsed.actorUserId).toBe("user-2");
    expect(parsed.from?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(parsed.to?.toISOString()).toBe("2026-12-20T23:59:59.999Z");
    expect(parsed.page).toBe(2);
    expect(parsed.pageSize).toBe(5);

    const withDates = listAuditLogsSchema.parse({
      from: new Date("2026-12-01T12:00:00.000Z"),
      to: "2026-12-20T12:00:00.000Z",
    });
    expect(withDates.from?.toISOString()).toBe("2026-12-01T12:00:00.000Z");
    expect(withDates.to?.toISOString()).toBe("2026-12-20T12:00:00.000Z");

    expect(
      listAuditLogsSchema.parse({ entityType: "submission" }).entityType,
    ).toBe("submission");
    expect(listAuditLogsSchema.parse({ entityType: "file" }).entityType).toBe(
      "file",
    );
  });

  it("rejeita ator acima do limite", () => {
    expect(
      listAuditLogsSchema.safeParse({ actorUserId: "a".repeat(101) }).success,
    ).toBe(false);
  });
});
