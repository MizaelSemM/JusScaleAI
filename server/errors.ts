export class DomainError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class EmailAlreadyInUseError extends DomainError {
  constructor() {
    super("Este e-mail já está cadastrado.", "EMAIL_IN_USE");
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = "Você não tem permissão para acessar este recurso.") {
    super(message, "FORBIDDEN");
  }
}

export class MissingOrganizationSelectionError extends DomainError {
  constructor() {
    super(
      "Selecione uma organização para continuar.",
      "MISSING_ORGANIZATION_SELECTION",
    );
  }
}

export class ClientNotFoundError extends DomainError {
  constructor() {
    super("Cliente não encontrado.", "CLIENT_NOT_FOUND");
  }
}

export class ClientDocumentInUseError extends DomainError {
  constructor() {
    super(
      "Já existe um cliente com este CPF/CNPJ nesta organização.",
      "CLIENT_DOCUMENT_IN_USE",
    );
  }
}

export class ClientArchivedError extends DomainError {
  constructor() {
    super(
      "Não é possível criar atendimento para um cliente arquivado.",
      "CLIENT_ARCHIVED",
    );
  }
}

export class MatterNotFoundError extends DomainError {
  constructor() {
    super("Atendimento não encontrado.", "MATTER_NOT_FOUND");
  }
}

export class MatterArchivedError extends DomainError {
  constructor() {
    super("Atendimento arquivado não pode ser alterado.", "MATTER_ARCHIVED");
  }
}

export class InvalidMatterStatusTransitionError extends DomainError {
  readonly from: string;
  readonly to: string;

  constructor(from: string, to: string) {
    super(
      `Transição de status inválida: ${from} → ${to}.`,
      "INVALID_MATTER_STATUS_TRANSITION",
    );
    this.from = from;
    this.to = to;
  }
}

export class AuditError extends DomainError {
  constructor() {
    super("Não foi possível registrar a auditoria.", "AUDIT_ERROR");
  }
}
