import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prismaBase } from "@/lib/prisma";
import {
  getFileStorage,
  isMemoryFileStorage,
  resetFileStorageForTests,
  type MemoryFileStorage,
} from "@/lib/storage";
import {
  runWithPublicTenant,
  runWithTenant,
  type TenantContext,
} from "@/lib/tenant-context";
import {
  ALLOWED_FILE_EXTENSIONS,
  UPLOAD_MAX_FILE_SIZE_BYTES,
} from "@/lib/storage/types";
import {
  InvalidSubmissionError,
  MatterNotFoundError,
  PublicSubmissionUnavailableError,
  FileNotFoundError,
} from "@/server/errors";
import {
  createCollectionLink,
  revokeCollectionLink,
} from "@/server/services/collection-links";
import { createClient } from "@/server/services/clients";
import { createForm, publishForm } from "@/server/services/forms";
import { archiveMatter, createMatter } from "@/server/services/matters";
import { resolvePublicLink as resolvePublicLinkService } from "@/server/services/public-links";
import {
  confirmUpload as confirmUploadService,
  purgeExpiredPendingUploads,
  startUpload as startUploadService,
  submitResponse as submitResponseService,
} from "@/server/services/public-submissions";
import type { PublicRequestContext } from "@/server/services/public-submissions";
import {
  getFileDownloadUrl,
  getResponseForMatter,
  listFilesForMatter,
} from "@/server/services/responses";

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

let orgAId: string;
let orgBId: string;
let ownerAId: string;
let memberAId: string;
let ownerBId: string;
let contextOwnerA: TenantContext;
let contextMemberA: TenantContext;
let contextOwnerB: TenantContext;

const DEFINITION = {
  fields: [
    {
      id: "nome",
      type: "TEXTO_CURTO",
      label: "Nome completo",
      helpText: null,
      required: true,
      order: 0,
    },
    {
      id: "email",
      type: "EMAIL",
      label: "E-mail",
      helpText: null,
      required: false,
      order: 1,
    },
    {
      id: "documentos",
      type: "ARQUIVO",
      label: "Documentos",
      helpText: null,
      required: true,
      order: 2,
    },
    {
      id: "extras",
      type: "ARQUIVO",
      label: "Extras",
      helpText: null,
      required: false,
      order: 3,
    },
  ],
};

// PDF mínimo válido para magic bytes.
const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n");
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const TEXT_BYTES = new TextEncoder().encode("conteúdo de texto simples\n");

function storage(): MemoryFileStorage {
  const current = getFileStorage();

  if (!isMemoryFileStorage(current)) {
    throw new Error("Testes de integração exigem MemoryFileStorage.");
  }

  return current;
}

async function setupLink(
  context: TenantContext,
  definition: unknown = DEFINITION,
): Promise<{
  token: string;
  linkId: string;
  matterId: string;
  clientId: string;
  formVersionId: string;
  submissionKey: string;
}> {
  const form = await createForm({
    name: `Formulário 008 ${suffix}`,
    definition,
  });
  const published = await publishForm(form.id);
  const formVersionId = published.latestVersion?.id ?? "";
  const client = await createClient({
    personType: "FISICA",
    name: `Cliente 008 ${suffix}`,
  });
  const matter = await createMatter({
    clientId: client.id,
    title: `Atendimento 008 ${suffix}`,
  });
  const created = await createCollectionLink({
    matterId: matter.id,
    formVersionId,
  });
  const view = await resolvePublicLink(created.token);

  return {
    token: created.token,
    linkId: created.link.id,
    matterId: matter.id,
    clientId: client.id,
    formVersionId,
    submissionKey: view?.submissionKey ?? "",
  };
}

async function startValidUpload(
  token: string,
  options: {
    fieldId?: string;
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
    organizationId?: string;
  },
) {
  const started = await startUpload(token, {
    fieldId: options.fieldId ?? "documentos",
    originalName: options.fileName,
    mimeType: options.mimeType,
    sizeBytes: options.bytes.byteLength,
  });

  storage().putObject(
    `${options.organizationId ?? orgAId}/${started.fileId}`,
    options.bytes,
    options.mimeType,
  );

  return started;
}

async function uploadAndConfirm(
  token: string,
  options: {
    fieldId?: string;
    fileName: string;
    mimeType: string;
    bytes: Uint8Array;
    organizationId?: string;
  },
) {
  const started = await startValidUpload(token, options);
  const confirmed = await confirmUpload(token, { fileId: started.fileId });
  return { fileId: started.fileId, confirmed };
}

beforeAll(async () => {
  const email = (prefix: string) => `${prefix}-${suffix}@exemplo.com`;

  const ownerA = await prismaBase.user.create({
    data: { name: "Owner 008 A", email: email("owner-a") },
    select: { id: true },
  });
  const memberA = await prismaBase.user.create({
    data: { name: "Member 008 A", email: email("member-a") },
    select: { id: true },
  });
  const ownerB = await prismaBase.user.create({
    data: { name: "Owner 008 B", email: email("owner-b") },
    select: { id: true },
  });
  const orgA = await prismaBase.organization.create({
    data: { name: `Org 008 A ${suffix}` },
    select: { id: true },
  });
  const orgB = await prismaBase.organization.create({
    data: { name: `Org 008 B ${suffix}` },
    select: { id: true },
  });

  await prismaBase.membership.createMany({
    data: [
      { userId: ownerA.id, organizationId: orgA.id, role: "OWNER" },
      { userId: memberA.id, organizationId: orgA.id, role: "MEMBER" },
      { userId: ownerB.id, organizationId: orgB.id, role: "OWNER" },
    ],
  });

  orgAId = orgA.id;
  orgBId = orgB.id;
  ownerAId = ownerA.id;
  memberAId = memberA.id;
  ownerBId = ownerB.id;
  contextOwnerA = { organizationId: orgAId, userId: ownerAId, role: "OWNER" };
  contextMemberA = {
    organizationId: orgAId,
    userId: memberAId,
    role: "MEMBER",
  };
  contextOwnerB = { organizationId: orgBId, userId: ownerBId, role: "OWNER" };
});

// Cada teste usa um IP distinto para não colidir contadores globais de rate
// limit com outros testes/arquivos rodando em paralelo.
let currentTestIp = "198.51.100.10";
let testIpCounter = 10;

function nextTestIp(): string {
  testIpCounter += 1;
  return `198.51.100.${testIpCounter}`;
}

function testContext(
  overrides: PublicRequestContext = {},
): PublicRequestContext {
  return { ip: currentTestIp, ...overrides };
}

function resolvePublicLink(
  token: string | null | undefined,
  options: Parameters<typeof resolvePublicLinkService>[1] = {},
) {
  return resolvePublicLinkService(token, {
    ...options,
    ip: options?.ip ?? currentTestIp,
  });
}

function startUpload(
  token: string,
  input: unknown,
  context: PublicRequestContext = testContext(),
) {
  return startUploadService(token, input, context);
}

function confirmUpload(
  token: string,
  input: unknown,
  context: PublicRequestContext = testContext(),
) {
  return confirmUploadService(token, input, context);
}

function submitResponse(
  token: string,
  input: unknown,
  context: PublicRequestContext = testContext(),
) {
  return submitResponseService(token, input, context);
}

beforeEach(() => {
  testIpCounter += 1;
  currentTestIp = `198.51.100.${testIpCounter}`;
  resetFileStorageForTests();
  storage().clear();
});

afterAll(async () => {
  await prismaBase.uploadedFile.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.formResponse.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.collectionLink.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.membership.deleteMany({
    where: { organizationId: { in: [orgAId, orgBId] } },
  });
  await prismaBase.organization.deleteMany({
    where: { id: { in: [orgAId, orgBId] } },
  });
  await prismaBase.user.deleteMany({
    where: { id: { in: [ownerAId, memberAId, ownerBId] } },
  });
  await prismaBase.$disconnect();
});

describe("Coleta pública — respostas e uploads com Postgres real", () => {
  it("recebe submissão válida, cria FormResponse e arquivos CONFIRMADOS e audita sem PII", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    expect(setup!.submissionKey).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const pdf = await uploadAndConfirm(setup!.token, {
      fieldId: "documentos",
      fileName: "Contrato social.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    expect(pdf.confirmed.scanStatus).toBe("NAO_VERIFICADO");
    expect(pdf.confirmed.sizeBytes).toBe(PDF_BYTES.byteLength);

    const extra = await uploadAndConfirm(setup!.token, {
      fieldId: "extras",
      fileName: "Observações.txt",
      mimeType: "text/plain",
      bytes: TEXT_BYTES,
    });

    const result = await submitResponse(setup!.token, {
      submissionKey: setup!.submissionKey,
      answers: {
        nome: "Maria da Silva",
        email: "maria@exemplo.com",
        documentos: [pdf.fileId],
        extras: [extra.fileId],
      },
    });

    expect(result.responseId).toBeTruthy();
    expect(result.submittedAt).toBeInstanceOf(Date);

    const storedResponse = await prismaBase.formResponse.findUniqueOrThrow({
      where: { id: result.responseId },
    });
    expect(storedResponse.organizationId).toBe(orgAId);
    expect(storedResponse.collectionLinkId).toBe(setup!.linkId);
    expect(storedResponse.matterId).toBe(setup!.matterId);
    expect(storedResponse.formVersionId).toBe(setup!.formVersionId);
    expect(storedResponse.answers).toEqual({
      nome: "Maria da Silva",
      email: "maria@exemplo.com",
      documentos: [pdf.fileId],
      extras: [extra.fileId],
    });
    expect(storedResponse.submissionKeyHash).toBeTruthy();
    expect(storedResponse.submissionKeyHash).not.toContain(
      setup!.submissionKey,
    );
    expect(storedResponse.submissionKeyHash).toHaveLength(64);

    const storedFiles = await prismaBase.uploadedFile.findMany({
      where: {
        id: { in: [pdf.fileId, extra.fileId] },
      },
      orderBy: { originalName: "asc" },
    });
    expect(storedFiles).toHaveLength(2);
    for (const file of storedFiles) {
      expect(file.organizationId).toBe(orgAId);
      expect(file.status).toBe("CONFIRMADO");
      expect(file.responseId).toBe(result.responseId);
      expect(file.scanStatus).toBe("NAO_VERIFICADO");
      expect(file.confirmedAt).toBeInstanceOf(Date);
      expect(file.storageKey).toBe(`${orgAId}/${file.id}`);
      expect(file.storageKey).not.toContain(file.originalName);
    }

    // Link concluído não pode mais ser aberto.
    expect(await resolvePublicLink(setup!.token)).toBeNull();

    const auditLogs = await prismaBase.auditLog.findMany({
      where: {
        organizationId: orgAId,
        entityType: "submission",
        entityId: result.responseId,
      },
    });
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      actorUserId: null,
      action: "submission.received",
      changedFields: [],
      metadata: null,
    });

    // Nenhum valor de resposta, nome de arquivo ou PII nos logs de auditoria.
    const serializedAudit = JSON.stringify(auditLogs);
    expect(serializedAudit).not.toContain("Maria da Silva");
    expect(serializedAudit).not.toContain("maria@exemplo.com");
    expect(serializedAudit).not.toContain("Contrato social.pdf");
    expect(serializedAudit).not.toContain("Observações.txt");
    expect(serializedAudit).not.toContain(pdf.fileId);

    // MEMBER da mesma organização acessa respostas e arquivos (sem storageKey).
    await runWithTenant(contextMemberA, async () => {
      const view = await getResponseForMatter(setup!.matterId);
      expect(view).not.toBeNull();
      expect(view?.id).toBe(result.responseId);
      expect(view?.formName).toBe(`Formulário 008 ${suffix}`);
      expect(view?.formVersion).toBe(1);
      expect(view?.fields.map((field) => field.fieldId)).toEqual([
        "nome",
        "email",
        "documentos",
        "extras",
      ]);
      expect(view?.fields[0]?.value).toBe("Maria da Silva");

      const files = await listFilesForMatter(setup!.matterId);
      expect(files).toHaveLength(2);
      expect(files.map((file) => file.originalName).sort()).toEqual([
        "Contrato social.pdf",
        "Observações.txt",
      ]);
      expect(files.every((file) => file.fieldLabel !== null)).toBe(true);
      expect(JSON.stringify(files)).not.toContain("storageKey");
      expect(JSON.stringify(files)).not.toContain(`${orgAId}/`);
    });
  });

  it("é idempotente pela submissionKey e rejeita segundo envio com outra chave", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    const pdf = await uploadAndConfirm(setup!.token, {
      fieldId: "documentos",
      fileName: "Documento.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });

    const payload = {
      submissionKey: setup!.submissionKey,
      answers: {
        nome: "João Pereira",
        documentos: [pdf.fileId],
      },
    };

    const first = await submitResponse(setup!.token, payload);
    const retry = await submitResponse(setup!.token, payload);
    expect(retry.responseId).toBe(first.responseId);
    expect(retry.submittedAt.getTime()).toBe(first.submittedAt.getTime());

    const responseCount = await prismaBase.formResponse.count({
      where: { collectionLinkId: setup!.linkId },
    });
    expect(responseCount).toBe(1);

    await expect(
      submitResponse(setup!.token, {
        ...payload,
        submissionKey: "outra-chave-de-idempotencia-diferente-123456",
      }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);

    // Reenvio real exige novo link para o mesmo atendimento.
    let newToken = "";
    let newKey = "";
    await runWithTenant(contextOwnerA, async () => {
      const created = await createCollectionLink({
        matterId: setup!.matterId,
        formVersionId: setup!.formVersionId,
      });
      newToken = created.token;
      const view = await resolvePublicLink(created.token);
      newKey = view?.submissionKey ?? "";
    });

    expect(newToken).not.toBe(setup!.token);
    const newPdf = await uploadAndConfirm(newToken, {
      fieldId: "documentos",
      fileName: "Novo documento.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    const second = await submitResponse(newToken, {
      submissionKey: newKey,
      answers: {
        nome: "João Pereira atualizado",
        documentos: [newPdf.fileId],
      },
    });
    expect(second.responseId).not.toBe(first.responseId);
    expect(
      await prismaBase.formResponse.count({
        where: { matterId: setup!.matterId },
      }),
    ).toBe(2);
  });

  it("rejeita campo desconhecido, tipo inválido e obrigatório ausente no servidor", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    const pdf = await uploadAndConfirm(setup!.token, {
      fieldId: "documentos",
      fileName: "Documento.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });

    const validAnswers = {
      nome: "Ana",
      documentos: [pdf.fileId],
    };

    const invalidAnswersList = [
      { ...validAnswers, campoDesconhecido: "invasor" },
      { ...validAnswers, nome: 123 },
      { ...validAnswers, nome: "   " },
      { ...validAnswers, documentos: "id-em-string" },
      { ...validAnswers, documentos: [] },
      { ...validAnswers, documentos: ["arquivo-inexistente"] },
      {
        nome: "Ana",
        documentos: [pdf.fileId],
        email: "email-invalido",
      },
      { documentos: [pdf.fileId] },
    ];

    for (const answers of invalidAnswersList) {
      await expect(
        submitResponse(setup!.token, {
          submissionKey: setup!.submissionKey,
          answers,
        }),
      ).rejects.toBeInstanceOf(InvalidSubmissionError);
    }

    expect(
      await prismaBase.formResponse.count({
        where: { collectionLinkId: setup!.linkId },
      }),
    ).toBe(0);

    // Erro é genérico: não revela qual validação falhou.
    await expect(
      submitResponse(setup!.token, {
        submissionKey: setup!.submissionKey,
        answers: { ...validAnswers, campoDesconhecido: "x" },
      }),
    ).rejects.toThrow(
      "Não foi possível validar o envio. Verifique os dados e tente novamente.",
    );
  });

  it("rejeita extensão/MIME forjados e magic bytes incompatíveis", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    // Extensão fora da allowlist.
    await expect(
      startUpload(setup!.token, {
        fieldId: "documentos",
        originalName: "script.exe",
        mimeType: "application/octet-stream",
        sizeBytes: 10,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // MIME incompatível com a extensão.
    await expect(
      startUpload(setup!.token, {
        fieldId: "documentos",
        originalName: "falso.pdf",
        mimeType: "image/png",
        sizeBytes: PNG_BYTES.byteLength,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Extensão e MIME válidos, mas bytes reais são PNG (extensão forjada).
    const forged = await startValidUpload(setup!.token, {
      fieldId: "documentos",
      fileName: "forjado.pdf",
      mimeType: "application/pdf",
      bytes: PNG_BYTES,
    });
    await expect(
      confirmUpload(setup!.token, { fileId: forged.fileId }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    const forgedRow = await prismaBase.uploadedFile.findUniqueOrThrow({
      where: { id: forged.fileId },
    });
    expect(forgedRow.status).toBe("PENDENTE");

    // Extensão .txt com bytes binários/control chars também é rejeitada.
    const binaryTxt = await startValidUpload(setup!.token, {
      fieldId: "documentos",
      fileName: "notas.txt",
      mimeType: "text/plain",
      bytes: new Uint8Array([0x00, 0x01, 0x02, 0xff]),
    });
    await expect(
      confirmUpload(setup!.token, { fileId: binaryTxt.fileId }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Content-Type real divergente do declarado é rejeitado.
    const started = await startUpload(setup!.token, {
      fieldId: "documentos",
      originalName: "documento.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });
    storage().putObject(
      `${orgAId}/${started.fileId}`,
      PDF_BYTES,
      "application/octet-stream",
    );
    await expect(
      confirmUpload(setup!.token, { fileId: started.fileId }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Upload sem PUT (objeto inexistente) é rejeitado.
    const missing = await startUpload(setup!.token, {
      fieldId: "documentos",
      originalName: "sem-envio.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });
    await expect(
      confirmUpload(setup!.token, { fileId: missing.fileId }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Todas as extensões da allowlist são aceitas pelo schema de início.
    let allowlistSetup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      allowlistSetup = await setupLink(contextOwnerA);
    });

    for (const [index, extension] of ALLOWED_FILE_EXTENSIONS.entries()) {
      const mime =
        extension === "pdf"
          ? "application/pdf"
          : extension === "jpg" || extension === "jpeg"
            ? "image/jpeg"
            : extension === "png"
              ? "image/png"
              : extension === "webp"
                ? "image/webp"
                : extension === "docx"
                  ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  : extension === "xlsx"
                    ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    : "text/plain";

      await expect(
        startUpload(allowlistSetup!.token, {
          fieldId: index < 5 ? "documentos" : "extras",
          originalName: `arquivo.${extension}`,
          mimeType: mime,
          sizeBytes: 10,
        }),
      ).resolves.toMatchObject({ fileId: expect.any(String) });
    }
  });

  it("rejeita arquivos acima dos limites por arquivo, por campo e por submissão", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    await expect(
      startUpload(setup!.token, {
        fieldId: "documentos",
        originalName: "grande.pdf",
        mimeType: "application/pdf",
        sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES + 1,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Limite de 5 arquivos por campo (PENDENTE já conta).
    for (let index = 0; index < 5; index += 1) {
      const started = await startUpload(setup!.token, {
        fieldId: "documentos",
        originalName: `doc-${index}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 10,
      });
      storage().putObject(
        `${orgAId}/${started.fileId}`,
        PDF_BYTES,
        "application/pdf",
      );
      await confirmUpload(setup!.token, { fileId: started.fileId });
    }

    await expect(
      startUpload(setup!.token, {
        fieldId: "documentos",
        originalName: "sexto.pdf",
        mimeType: "application/pdf",
        sizeBytes: 10,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Limite total de 50 MB por link: 5 arquivos de 10 MB registrados +
    // novo arquivo em outro campo excede o total declarado.
    let totalSetup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      totalSetup = await setupLink(contextOwnerA);
    });

    for (let index = 0; index < 5; index += 1) {
      await startUpload(totalSetup!.token, {
        fieldId: "documentos",
        originalName: `grande-${index}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: UPLOAD_MAX_FILE_SIZE_BYTES,
      });
    }

    await expect(
      startUpload(totalSetup!.token, {
        fieldId: "extras",
        originalName: "excedente.txt",
        mimeType: "text/plain",
        sizeBytes: 1,
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Confirmação também valida o tamanho real do objeto.
    let actualSetup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      actualSetup = await setupLink(contextOwnerA);
    });
    const actual = await startUpload(actualSetup!.token, {
      fieldId: "extras",
      originalName: "real.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });
    storage().putObject(
      `${orgAId}/${actual.fileId}`,
      new Uint8Array(UPLOAD_MAX_FILE_SIZE_BYTES + 1),
      "application/pdf",
    );
    await expect(
      confirmUpload(actualSetup!.token, { fileId: actual.fileId }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
  });

  it("bloqueia link expirado, revogado, atendimento arquivado e cliente arquivado em cada chamada", async () => {
    let expired: Awaited<ReturnType<typeof setupLink>>;
    let revoked: Awaited<ReturnType<typeof setupLink>>;
    let archivedMatter: Awaited<ReturnType<typeof setupLink>>;
    let archivedClient: Awaited<ReturnType<typeof setupLink>>;
    let revalidated: Awaited<ReturnType<typeof setupLink>>;

    await runWithTenant(contextOwnerA, async () => {
      expired = await setupLink(contextOwnerA);
      revoked = await setupLink(contextOwnerA);
      archivedMatter = await setupLink(contextOwnerA);
      archivedClient = await setupLink(contextOwnerA);
      revalidated = await setupLink(contextOwnerA);

      await prismaBase.collectionLink.update({
        where: { id: expired.linkId },
        data: { expiresAt: new Date("2020-01-01T00:00:00.000Z") },
      });
      await revokeCollectionLink({ linkId: revoked.linkId });
      await archiveMatter(archivedMatter.matterId);

      const archivedClientRow = await prismaBase.client.findUniqueOrThrow({
        where: { id: archivedClient.clientId },
      });
      expect(archivedClientRow.archivedAt).toBeNull();
      await prismaBase.client.update({
        where: { id: archivedClient.clientId },
        data: { archivedAt: new Date() },
      });
    });

    const uploadInput = (index: number) => ({
      fieldId: "documentos",
      originalName: `arquivo-${index}.pdf`,
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });
    const submitInput = (key: string) => ({
      submissionKey: key,
      answers: { nome: "Cliente" },
    });

    const cases = [expired!, revoked!, archivedMatter!, archivedClient!];
    let index = 0;
    for (const current of cases) {
      index += 1;
      const context = { ip: nextTestIp() };
      await expect(
        startUpload(current.token, uploadInput(index), context),
      ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
      await expect(
        confirmUpload(current.token, { fileId: "qualquer" }, context),
      ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
      await expect(
        submitResponse(
          current.token,
          submitInput(current.submissionKey),
          context,
        ),
      ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
    }

    // Erros são genéricos e idênticos entre condições.
    const errors = await Promise.all(
      cases.map((current) =>
        submitResponse(current.token, submitInput(current.submissionKey), {
          ip: nextTestIp(),
        }).catch((error: unknown) => error),
      ),
    );
    const messages = new Set(errors.map((error) => (error as Error).message));
    expect(messages.size).toBe(1);
    expect([...messages][0]).toBe(
      "Este link de coleta não está mais disponível. Solicite um novo link ao escritório responsável.",
    );

    // Revalidação a cada chamada: começa upload com link ativo, depois
    // revoga; confirmação falha mesmo com o objeto já enviado.
    const started = await startValidUpload(revalidated!.token, {
      fieldId: "documentos",
      fileName: "doc.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await runWithTenant(contextOwnerA, async () => {
      await revokeCollectionLink({ linkId: revalidated.linkId });
    });
    await expect(
      confirmUpload(revalidated!.token, { fileId: started.fileId }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);

    // Revalidação no envio: confirma arquivo e depois arquiva o atendimento.
    let late: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      late = await setupLink(contextOwnerA);
    });
    const confirmed = await uploadAndConfirm(late!.token, {
      fieldId: "documentos",
      fileName: "doc.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await runWithTenant(contextOwnerA, async () => {
      await archiveMatter(late!.matterId);
    });
    await expect(
      submitResponse(late!.token, {
        submissionKey: late!.submissionKey,
        answers: { nome: "Cliente", documentos: [confirmed.fileId] },
      }),
    ).rejects.toBeInstanceOf(PublicSubmissionUnavailableError);
  });

  it("isola organizações: org B nunca lê respostas/arquivos da org A e download exige contexto autenticado", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    const pdf = await uploadAndConfirm(setup!.token, {
      fieldId: "documentos",
      fileName: "Segredo.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });

    const submitted = await submitResponse(setup!.token, {
      submissionKey: setup!.submissionKey,
      answers: { nome: "Cliente sigiloso", documentos: [pdf.fileId] },
    });

    await runWithTenant(contextOwnerB, async () => {
      await expect(
        getResponseForMatter(setup!.matterId),
      ).rejects.toBeInstanceOf(MatterNotFoundError);
      await expect(listFilesForMatter(setup!.matterId)).rejects.toBeInstanceOf(
        MatterNotFoundError,
      );
      await expect(
        getFileDownloadUrl({ fileId: pdf.fileId }),
      ).rejects.toBeInstanceOf(FileNotFoundError);
    });

    // Contexto público não pode baixar arquivo autenticado.
    await expect(
      runWithPublicTenant(orgAId, () =>
        getFileDownloadUrl({ fileId: pdf.fileId }),
      ),
    ).rejects.toThrow("contexto autenticado");

    // Sem contexto algum também falha.
    await expect(getFileDownloadUrl({ fileId: pdf.fileId })).rejects.toThrow();

    // MEMBER da própria org baixa com URL assinada <= 60s e auditoria do ator.
    await runWithTenant(contextMemberA, async () => {
      const before = Date.now();
      const download = await getFileDownloadUrl({ fileId: pdf.fileId });
      expect(download.fileId).toBe(pdf.fileId);
      expect(download.fileName).toBe("Segredo.pdf");
      expect(download.mimeType).toBe("application/pdf");
      expect(download.scanStatus).toBe("NAO_VERIFICADO");
      expect(download.url).toContain("memory://download/");
      expect(download.expiresAt.getTime()).toBeLessThanOrEqual(
        before + 60_000 + 1000,
      );
      expect(download.expiresAt.getTime()).toBeGreaterThan(before);
    });

    const auditLogs = await prismaBase.auditLog.findMany({
      where: {
        organizationId: orgAId,
        entityType: "file",
        entityId: pdf.fileId,
      },
    });
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      actorUserId: memberAId,
      action: "file.downloaded",
      changedFields: [],
      metadata: null,
    });
    const serialized = JSON.stringify(auditLogs);
    expect(serialized).not.toContain("Segredo.pdf");
    expect(serialized).not.toContain("Cliente sigiloso");
    expect(serialized).not.toContain("memory://");
    expect(serialized).not.toContain(`${orgAId}/${pdf.fileId}`);
    expect(serialized).not.toContain(setup!.token);

    // Arquivo PENDENTE ou confirmado sem resposta não pode ser baixado.
    const pendingSetup = await runWithTenant(contextOwnerA, () =>
      setupLink(contextOwnerA),
    );
    const pending = await startValidUpload(pendingSetup.token, {
      fieldId: "documentos",
      fileName: "Pendente.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await expect(
      runWithTenant(contextOwnerA, () =>
        getFileDownloadUrl({ fileId: pending.fileId }),
      ),
    ).rejects.toBeInstanceOf(FileNotFoundError);

    const orphan = await uploadAndConfirm(pendingSetup.token, {
      fieldId: "documentos",
      fileName: "Orfao.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await expect(
      runWithTenant(contextOwnerA, () =>
        getFileDownloadUrl({ fileId: orphan.fileId }),
      ),
    ).rejects.toBeInstanceOf(FileNotFoundError);

    // Resposta da org A não aparece para outra org (com matéria própria).
    let matterB: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerB, async () => {
      matterB = await setupLink(contextOwnerB);
    });
    await runWithTenant(contextOwnerB, async () => {
      expect(await getResponseForMatter(matterB!.matterId)).toBeNull();
      expect(await listFilesForMatter(matterB!.matterId)).toEqual([]);
    });

    // fileId alheio não pode ser vinculado à resposta do link da org B,
    // mesmo com o token público válido e arquivo da mesma extensão.
    const fileB = await uploadAndConfirm(matterB!.token, {
      fieldId: "documentos",
      fileName: "Documento B.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
      organizationId: orgBId,
    });
    await expect(
      submitResponse(matterB!.token, {
        submissionKey: matterB!.submissionKey,
        answers: { nome: "Cliente B", documentos: [pdf.fileId] },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
    expect(
      await prismaBase.formResponse.count({
        where: { collectionLinkId: matterB!.linkId },
      }),
    ).toBe(0);

    const submittedB = await submitResponse(matterB!.token, {
      submissionKey: matterB!.submissionKey,
      answers: { nome: "Cliente B", documentos: [fileB.fileId] },
    });
    const storedB = await prismaBase.formResponse.findUniqueOrThrow({
      where: { id: submittedB.responseId },
      select: { organizationId: true, matterId: true },
    });
    expect(storedB).toEqual({
      organizationId: orgBId,
      matterId: matterB!.matterId,
    });
    const storedFileA = await prismaBase.uploadedFile.findUniqueOrThrow({
      where: { id: pdf.fileId },
      select: { organizationId: true, responseId: true },
    });
    expect(storedFileA).toEqual({
      organizationId: orgAId,
      responseId: submitted.responseId,
    });
    expect(submitted.responseId).toBeTruthy();
  });

  it("rejeita FKs compostas cross-tenant de FormResponse e UploadedFile", async () => {
    let setupA: Awaited<ReturnType<typeof setupLink>>;
    let setupB: Awaited<ReturnType<typeof setupLink>>;
    let freeLinkAId = "";
    let freeLinkBId = "";

    await runWithTenant(contextOwnerA, async () => {
      setupA = await setupLink(contextOwnerA);
      const extra = await createCollectionLink({
        matterId: setupA.matterId,
        formVersionId: setupA.formVersionId,
      });
      freeLinkAId = extra.link.id;
    });

    await runWithTenant(contextOwnerB, async () => {
      setupB = await setupLink(contextOwnerB);
      const extra = await createCollectionLink({
        matterId: setupB.matterId,
        formVersionId: setupB.formVersionId,
      });
      freeLinkBId = extra.link.id;
    });

    const fileA = await uploadAndConfirm(setupA!.token, {
      fieldId: "documentos",
      fileName: "Contrato A.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    const responseA = await submitResponse(setupA!.token, {
      submissionKey: setupA!.submissionKey,
      answers: { nome: "Cliente A", documentos: [fileA.fileId] },
    });

    const fileB = await uploadAndConfirm(setupB!.token, {
      fieldId: "documentos",
      fileName: "Contrato B.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
      organizationId: orgBId,
    });
    const responseB = await submitResponse(setupB!.token, {
      submissionKey: setupB!.submissionKey,
      answers: { nome: "Cliente B", documentos: [fileB.fileId] },
    });

    // FormResponse: link, atendimento e versão do formulário precisam ser da
    // mesma organização. Cada caso tem apenas uma FK cruzada e as demais válidas.
    const crossResponses = [
      {
        organizationId: orgAId,
        collectionLinkId: freeLinkBId,
        matterId: setupA!.matterId,
        formVersionId: setupA!.formVersionId,
      },
      {
        organizationId: orgAId,
        collectionLinkId: freeLinkAId,
        matterId: setupB!.matterId,
        formVersionId: setupA!.formVersionId,
      },
      {
        organizationId: orgAId,
        collectionLinkId: freeLinkAId,
        matterId: setupA!.matterId,
        formVersionId: setupB!.formVersionId,
      },
      {
        organizationId: orgBId,
        collectionLinkId: freeLinkAId,
        matterId: setupB!.matterId,
        formVersionId: setupB!.formVersionId,
      },
      {
        organizationId: orgBId,
        collectionLinkId: freeLinkBId,
        matterId: setupA!.matterId,
        formVersionId: setupB!.formVersionId,
      },
      {
        organizationId: orgBId,
        collectionLinkId: freeLinkBId,
        matterId: setupB!.matterId,
        formVersionId: setupA!.formVersionId,
      },
    ];

    for (const [index, data] of crossResponses.entries()) {
      await expect(
        prismaBase.formResponse.create({
          data: {
            ...data,
            answers: { nome: "Tentativa cross-tenant" },
            submissionKeyHash: `cross-fr-${index}-${suffix}-${Date.now()}`,
          },
        }),
      ).rejects.toMatchObject({ code: "P2003" });
    }

    // UploadedFile: link e resposta (quando presente) precisam ser da mesma
    // organização; cada caso cruza apenas uma das FKs.
    const crossFiles = [
      {
        organizationId: orgAId,
        collectionLinkId: freeLinkBId,
        responseId: responseA.responseId,
      },
      {
        organizationId: orgAId,
        collectionLinkId: freeLinkAId,
        responseId: responseB.responseId,
      },
      {
        organizationId: orgBId,
        collectionLinkId: freeLinkAId,
        responseId: responseB.responseId,
      },
      {
        organizationId: orgBId,
        collectionLinkId: freeLinkBId,
        responseId: responseA.responseId,
      },
    ];

    for (const [index, data] of crossFiles.entries()) {
      await expect(
        prismaBase.uploadedFile.create({
          data: {
            ...data,
            fieldId: "documentos",
            storageKey: `cross-file-${index}-${suffix}-${Date.now()}`,
            originalName: `cross-${index}.pdf`,
            mimeType: "application/pdf",
            sizeBytes: PDF_BYTES.byteLength,
            status: "PENDENTE",
          },
        }),
      ).rejects.toMatchObject({ code: "P2003" });
    }

    expect(
      await prismaBase.formResponse.count({
        where: {
          matterId: { in: [setupA!.matterId, setupB!.matterId] },
        },
      }),
    ).toBe(2);
    expect(
      await prismaBase.uploadedFile.count({
        where: {
          collectionLinkId: { in: [freeLinkAId, freeLinkBId] },
        },
      }),
    ).toBe(0);
  });

  it("sanitiza o nome original, gera storageKey sem o nome e vincula arquivos ao campo correto", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    const started = await startUpload(setup!.token, {
      fieldId: "documentos",
      originalName: "C:\\Users\\cliente\\..\\Meu\u0000 Contrato.pdf",
      mimeType: "application/pdf",
      sizeBytes: PDF_BYTES.byteLength,
    });

    const row = await prismaBase.uploadedFile.findUniqueOrThrow({
      where: { id: started.fileId },
    });
    expect(row.originalName).toBe("Meu Contrato.pdf");
    expect(row.originalName).not.toContain("\u0000");
    expect(row.originalName).not.toContain("\\");
    expect(row.storageKey).toBe(`${orgAId}/${row.id}`);
    expect(row.storageKey).not.toContain("Meu Contrato");
    expect(row.storageKey).not.toContain("Contrato");
    expect(row.status).toBe("PENDENTE");
    expect(row.mimeType).toBe("application/pdf");

    // Nome com caminho Unix e nome vazio após sanitização.
    const started2 = await startUpload(setup!.token, {
      fieldId: "extras",
      originalName: "../../../etc/passwd.txt",
      mimeType: "text/plain",
      sizeBytes: TEXT_BYTES.byteLength,
    });
    const row2 = await prismaBase.uploadedFile.findUniqueOrThrow({
      where: { id: started2.fileId },
    });
    expect(row2.originalName).toBe("passwd.txt");

    // Arquivo confirmado no campo "extras" não pode ser referenciado em
    // "documentos" na submissão.
    storage().putObject(
      `${orgAId}/${started.fileId}`,
      PDF_BYTES,
      "application/pdf",
    );
    await confirmUpload(setup!.token, { fileId: started.fileId });

    const textStarted = await startValidUpload(setup!.token, {
      fieldId: "extras",
      fileName: "extra.txt",
      mimeType: "text/plain",
      bytes: TEXT_BYTES,
    });
    await confirmUpload(setup!.token, { fileId: textStarted.fileId });

    await expect(
      submitResponse(setup!.token, {
        submissionKey: setup!.submissionKey,
        answers: {
          nome: "Cliente",
          documentos: [textStarted.fileId],
        },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);

    // Arquivo PENDENTE também não pode ser referenciado.
    const pending = await startValidUpload(setup!.token, {
      fieldId: "extras",
      fileName: "pendente.txt",
      mimeType: "text/plain",
      bytes: TEXT_BYTES,
    });
    await expect(
      submitResponse(setup!.token, {
        submissionKey: setup!.submissionKey,
        answers: {
          nome: "Cliente",
          documentos: [started.fileId],
          extras: [pending.fileId],
        },
      }),
    ).rejects.toBeInstanceOf(InvalidSubmissionError);
  });

  it("expurgo remove somente uploads PENDENTES com mais de 24h", async () => {
    let setup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      setup = await setupLink(contextOwnerA);
    });

    const oldPending = await startValidUpload(setup!.token, {
      fieldId: "documentos",
      fileName: "antigo.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    const recentPending = await startValidUpload(setup!.token, {
      fieldId: "documentos",
      fileName: "recente.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    const oldConfirmed = await uploadAndConfirm(setup!.token, {
      fieldId: "documentos",
      fileName: "confirmado.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });

    const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const recentDate = new Date(Date.now() - 60 * 60 * 1000);

    await prismaBase.uploadedFile.update({
      where: { id: oldPending.fileId },
      data: { createdAt: oldDate },
    });
    await prismaBase.uploadedFile.update({
      where: { id: recentPending.fileId },
      data: { createdAt: recentDate },
    });
    await prismaBase.uploadedFile.update({
      where: { id: oldConfirmed.fileId },
      data: { createdAt: oldDate },
    });

    const result = await purgeExpiredPendingUploads();

    expect(result.deleted).toBeGreaterThanOrEqual(1);
    expect(result.failed).toBe(0);

    expect(
      await prismaBase.uploadedFile.findUnique({
        where: { id: oldPending.fileId },
      }),
    ).toBeNull();
    expect(
      storage().getObject(`${orgAId}/${oldPending.fileId}`),
    ).toBeUndefined();

    expect(
      await prismaBase.uploadedFile.findUnique({
        where: { id: recentPending.fileId },
      }),
    ).not.toBeNull();
    expect(
      await prismaBase.uploadedFile.findUnique({
        where: { id: oldConfirmed.fileId },
      }),
    ).not.toBeNull();
    expect(
      storage().getObject(`${orgAId}/${oldConfirmed.fileId}`),
    ).toBeDefined();

    // Expurgo com limite customizado não toca no PENDENTE recente.
    const custom = await purgeExpiredPendingUploads({
      olderThanHours: 1,
      now: new Date(recentDate.getTime() + 2 * 60 * 60 * 1000),
    });
    expect(custom.deleted).toBeGreaterThanOrEqual(1);
    expect(
      await prismaBase.uploadedFile.findUnique({
        where: { id: recentPending.fileId },
      }),
    ).toBeNull();
  });

  it("expurgo remove uploads CONFIRMADOS órfãos de links expirados, revogados e já respondidos", async () => {
    let expiredSetup: Awaited<ReturnType<typeof setupLink>>;
    let revokedSetup: Awaited<ReturnType<typeof setupLink>>;
    let submittedSetup: Awaited<ReturnType<typeof setupLink>>;
    await runWithTenant(contextOwnerA, async () => {
      expiredSetup = await setupLink(contextOwnerA);
      revokedSetup = await setupLink(contextOwnerA);
      submittedSetup = await setupLink(contextOwnerA);
    });

    const expiredFile = await uploadAndConfirm(expiredSetup!.token, {
      fieldId: "documentos",
      fileName: "expirado.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await prismaBase.collectionLink.update({
      where: { id: expiredSetup!.linkId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const revokedFile = await uploadAndConfirm(revokedSetup!.token, {
      fieldId: "documentos",
      fileName: "revogado.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await runWithTenant(contextOwnerA, async () => {
      await revokeCollectionLink({ linkId: revokedSetup!.linkId });
    });

    const linkedFile = await uploadAndConfirm(submittedSetup!.token, {
      fieldId: "documentos",
      fileName: "vinculado.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    const orphanFile = await uploadAndConfirm(submittedSetup!.token, {
      fieldId: "extras",
      fileName: "orfao.pdf",
      mimeType: "application/pdf",
      bytes: PDF_BYTES,
    });
    await submitResponse(submittedSetup!.token, {
      submissionKey: submittedSetup!.submissionKey,
      answers: {
        nome: "Cliente",
        documentos: [linkedFile.fileId],
      },
    });

    const result = await purgeExpiredPendingUploads();

    expect(result.failed).toBe(0);

    for (const removed of [
      expiredFile.fileId,
      revokedFile.fileId,
      orphanFile.fileId,
    ]) {
      expect(
        await prismaBase.uploadedFile.findUnique({ where: { id: removed } }),
      ).toBeNull();
      expect(storage().getObject(`${orgAId}/${removed}`)).toBeUndefined();
    }

    // Arquivo referenciado na resposta continua vinculado e disponível.
    expect(
      await prismaBase.uploadedFile.findUnique({
        where: { id: linkedFile.fileId },
      }),
    ).not.toBeNull();
    expect(storage().getObject(`${orgAId}/${linkedFile.fileId}`)).toBeDefined();
  });
});
