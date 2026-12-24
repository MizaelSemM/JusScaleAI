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

export class FormNotFoundError extends DomainError {
  constructor() {
    super("Formulário não encontrado.", "FORM_NOT_FOUND");
  }
}

export class FormArchivedError extends DomainError {
  constructor() {
    super("Formulário arquivado não pode ser alterado.", "FORM_ARCHIVED");
  }
}

export class FormAlreadyPublishedError extends DomainError {
  constructor() {
    super("Este formulário já está publicado.", "FORM_ALREADY_PUBLISHED");
  }
}

export class FormWithoutFieldsError extends DomainError {
  constructor() {
    super(
      "Adicione ao menos um campo antes de publicar o formulário.",
      "FORM_WITHOUT_FIELDS",
    );
  }
}

export class InvalidFormDefinitionError extends DomainError {
  constructor() {
    super("A definição do formulário é inválida.", "INVALID_FORM_DEFINITION");
  }
}

export class CollectionLinkNotFoundError extends DomainError {
  constructor() {
    super("Link de coleta não encontrado.", "COLLECTION_LINK_NOT_FOUND");
  }
}

export class FormNotPublishedError extends DomainError {
  constructor() {
    super(
      "O formulário precisa estar publicado para gerar um link de coleta.",
      "FORM_NOT_PUBLISHED",
    );
  }
}

export class CollectionLinkExpiredError extends DomainError {
  constructor() {
    super("Link de coleta expirado.", "COLLECTION_LINK_EXPIRED");
  }
}

export class CollectionLinkRevokedError extends DomainError {
  constructor() {
    super("Link de coleta revogado.", "COLLECTION_LINK_REVOKED");
  }
}

export class PublicSubmissionUnavailableError extends DomainError {
  constructor() {
    super(
      "Este link de coleta não está mais disponível. Solicite um novo link ao escritório responsável.",
      "COLLECTION_UNAVAILABLE",
    );
  }
}

export class PublicRateLimitError extends DomainError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds = 60) {
    super(
      "Muitas tentativas. Aguarde um instante e tente novamente.",
      "RATE_LIMITED",
    );
    this.retryAfterSeconds = Math.max(1, Math.floor(retryAfterSeconds));
  }
}

export class InvalidSubmissionError extends DomainError {
  constructor() {
    super(
      "Não foi possível validar o envio. Verifique os dados e tente novamente.",
      "INVALID_SUBMISSION",
    );
  }
}

export class UploadFailedError extends DomainError {
  constructor() {
    super(
      "Não foi possível iniciar o envio do arquivo. Tente novamente.",
      "UPLOAD_FAILED",
    );
  }
}

export class FileNotFoundError extends DomainError {
  constructor() {
    super("Arquivo não encontrado.", "FILE_NOT_FOUND");
  }
}

export class FileUnavailableError extends DomainError {
  constructor() {
    super("Arquivo indisponível para download.", "FILE_UNAVAILABLE");
  }
}
