export type RuntimeModelField = {
  name?: unknown;
  kind?: unknown;
  type?: unknown;
  relationName?: unknown;
};

export type RuntimeDataModel = {
  models?: Record<string, { fields?: RuntimeModelField[] } | undefined>;
};

export type TenantOperationArgs = {
  runtimeDataModel: RuntimeDataModel | null | undefined;
  model: string;
  operation: string;
  data?: unknown;
  create?: unknown;
  update?: unknown;
  where?: unknown;
};

export class TenantRelationMetadataError extends Error {
  constructor(model: string) {
    super(
      `Metadados de relações indisponíveis ou inválidos para o model ${model}; operação bloqueada por segurança.`,
    );
    this.name = "TenantRelationMetadataError";
  }
}

export class NestedTenantWriteError extends Error {
  readonly model: string;
  readonly relation: string;
  readonly operation: string;
  readonly field: string;

  constructor(
    model: string,
    relation: string,
    operation: string,
    field = "data",
    message?: string,
  ) {
    super(
      message ??
        `Escrita aninhada na relação "${relation}" (campo "${field}") do model ${model} não é permitida via tenantDb() (operação: ${operation}).`,
    );
    this.name = new.target.name;
    this.model = model;
    this.relation = relation;
    this.operation = operation;
    this.field = field;
  }
}

export class OrganizationReassignmentError extends NestedTenantWriteError {
  constructor(
    model: string,
    relation: string,
    operation: string,
    field = "data",
  ) {
    super(
      model,
      relation,
      operation,
      field,
      `A relação "${relation}" do model ${model} não pode ser alterada ou vinculada via tenantDb() (operação: ${operation}, campo: "${field}").`,
    );
  }
}

export class UnsupportedTenantRelationFilterError extends Error {
  readonly model: string;
  readonly relation: string;
  readonly operation: string;

  constructor(model: string, relation: string, operation: string) {
    super(
      `Filtro pela relação "${relation}" do model ${model} não é suportado via tenantDb() (operação: ${operation}).`,
    );
    this.name = "UnsupportedTenantRelationFilterError";
    this.model = model;
    this.relation = relation;
    this.operation = operation;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readRuntimeDataModel(source: unknown): RuntimeDataModel | null {
  if (!isRecord(source)) {
    return null;
  }

  const direct = source._runtimeDataModel;
  if (isRecord(direct) && isRecord(direct.models)) {
    return direct as RuntimeDataModel;
  }

  const original = source._originalClient;
  if (isRecord(original) && original !== source) {
    return readRuntimeDataModel(original);
  }

  return null;
}

export function getRelationFields(
  runtimeDataModel: RuntimeDataModel | null | undefined,
  model: string,
): Set<string> {
  if (!runtimeDataModel || !isRecord(runtimeDataModel.models)) {
    throw new TenantRelationMetadataError(model);
  }

  const modelMetadata = runtimeDataModel.models[model];
  if (!isRecord(modelMetadata) || !Array.isArray(modelMetadata.fields)) {
    throw new TenantRelationMetadataError(model);
  }

  const relationFields = new Set<string>();

  for (const field of modelMetadata.fields) {
    if (
      !isRecord(field) ||
      typeof field.name !== "string" ||
      field.name.length === 0
    ) {
      throw new TenantRelationMetadataError(model);
    }

    if (field.kind === "object" || typeof field.relationName === "string") {
      relationFields.add(field.name);
      continue;
    }

    if (
      field.kind !== "scalar" &&
      field.kind !== "enum" &&
      field.kind !== "unsupported"
    ) {
      throw new TenantRelationMetadataError(model);
    }
  }

  return relationFields;
}

function inspectWriteValue(
  value: unknown,
  relationFields: Set<string>,
  model: string,
  operation: string,
  fieldName: "data" | "create" | "update",
): void {
  if (value === undefined) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      inspectWriteValue(item, relationFields, model, operation, fieldName);
    }
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, fieldValue] of Object.entries(value)) {
    if (fieldValue === undefined || !relationFields.has(key)) {
      continue;
    }

    if (key === "organization") {
      throw new OrganizationReassignmentError(model, key, operation, fieldName);
    }

    throw new NestedTenantWriteError(model, key, operation, fieldName);
  }
}

function inspectWhereValue(
  value: unknown,
  relationFields: Set<string>,
  model: string,
  operation: string,
): void {
  if (value === undefined) {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      inspectWhereValue(item, relationFields, model, operation);
    }
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, fieldValue] of Object.entries(value)) {
    if (fieldValue === undefined) {
      continue;
    }

    if (relationFields.has(key)) {
      throw new UnsupportedTenantRelationFilterError(model, key, operation);
    }
  }

  for (const combinator of ["AND", "OR", "NOT"] as const) {
    if (value[combinator] !== undefined) {
      inspectWhereValue(value[combinator], relationFields, model, operation);
    }
  }
}

export function assertSafeTenantOperation({
  runtimeDataModel,
  model,
  operation,
  data,
  create,
  update,
  where,
}: TenantOperationArgs): void {
  const relationFields = getRelationFields(runtimeDataModel, model);

  inspectWriteValue(data, relationFields, model, operation, "data");
  inspectWriteValue(create, relationFields, model, operation, "create");
  inspectWriteValue(update, relationFields, model, operation, "update");
  inspectWhereValue(where, relationFields, model, operation);
}
