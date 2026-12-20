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
