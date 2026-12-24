import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { hashCollectionToken } from "../lib/collection-token";
import {
  createE2ePrismaClient,
  e2eEmail,
  e2eMarkerName,
} from "../tests/helpers/e2e-db";
import {
  completePublicFormViaUi,
  createClientViaUi,
  createCollectionLinkViaUi,
  createMatterViaUi,
  createPublishedFormViaUi,
  minimalPdfBytes,
  signupViaUi,
  uniqueSuffix,
} from "./support/collection";

test("fluxo completo: cadastro, CRM, formulário, link, upload, resposta e download", async ({
  page,
  browser,
}) => {
  const suffix = uniqueSuffix();
  const organizationName = e2eMarkerName(`Fluxo completo ${suffix}`);
  const signupEmail = e2eEmail(`flow-${suffix}`);
  const userName = `Advogado E2E ${suffix}`;
  const clientName = `Cliente E2E ${suffix}`;
  const matterTitle = `Atendimento E2E ${suffix}`;
  const formName = `Formulário E2E ${suffix}`;
  const answerName = `Maria E2E ${suffix}`;
  const fileName = `documento-e2e-${suffix}.pdf`;
  const pdfBytes = minimalPdfBytes();

  const prisma = createE2ePrismaClient();

  try {
    await signupViaUi(page, {
      name: userName,
      organizationName,
      email: signupEmail,
    });

    const { clientId, clientUrl } = await createClientViaUi(page, {
      name: clientName,
      email: `cliente-${suffix}@exemplo.com`,
      phone: "(11) 91234-5678",
      notes: "Cliente criado pelo fluxo E2E.",
    });

    await page.goto(clientUrl);
    await expect(
      page.getByRole("heading", { name: clientName, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText(clientName).first()).toBeVisible();

    const { matterId, matterUrl } = await createMatterViaUi(page, {
      clientName,
      title: matterTitle,
      area: "Cível",
      description: "Atendimento criado pelo fluxo E2E.",
    });

    const organization = await prisma.membership.findFirstOrThrow({
      where: { user: { email: signupEmail } },
      select: { organizationId: true },
    });
    expect(organization.organizationId).toBeTruthy();

    const client = await prisma.client.findUniqueOrThrow({
      where: { id: clientId },
      select: { id: true, organizationId: true },
    });
    const matter = await prisma.matter.findUniqueOrThrow({
      where: { id: matterId },
      select: { id: true, organizationId: true, clientId: true, title: true },
    });
    expect(client.organizationId).toBe(organization.organizationId);
    expect(matter.organizationId).toBe(client.organizationId);
    expect(matter.clientId).toBe(clientId);
    expect(matter.title).toBe(matterTitle);

    const { formId, formUrl } = await createPublishedFormViaUi(page, {
      name: formName,
      description: "Formulário criado pelo fluxo E2E.",
      area: "Cível",
      fields: [
        { type: "TEXTO_CURTO", label: "Nome completo", required: true },
        { type: "ARQUIVO", label: "Documento de identidade", required: true },
      ],
    });

    const form = await prisma.form.findUniqueOrThrow({
      where: { id: formId },
      select: {
        id: true,
        organizationId: true,
        name: true,
        status: true,
        currentVersion: true,
      },
    });
    expect(form).toMatchObject({
      organizationId: organization.organizationId,
      name: formName,
      status: "PUBLICADO",
      currentVersion: 1,
    });

    await page.goto(formUrl);
    await expect(
      page.getByRole("heading", { name: formName, level: 1 }),
    ).toBeVisible();

    await page.goto(matterUrl);
    await expect(
      page.getByRole("heading", { name: matterTitle, level: 1 }),
    ).toBeVisible();

    const { token, publicUrl } = await createCollectionLinkViaUi(page, {
      formName,
      validityDays: 7,
    });
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);

    const link = await prisma.collectionLink.findFirstOrThrow({
      where: { matterId },
      select: {
        id: true,
        organizationId: true,
        matterId: true,
        formVersionId: true,
        tokenHash: true,
        status: true,
      },
    });
    expect(link.organizationId).toBe(organization.organizationId);
    expect(link.status).toBe("ATIVO");
    expect(link.tokenHash).toBe(hashCollectionToken(token));
    expect(link.tokenHash).not.toBe(token);
    expect(link.tokenHash).not.toContain(token);
    expect(JSON.stringify(link)).not.toContain(token);

    const publicContext = await browser.newContext();
    const publicPage = await publicContext.newPage();

    try {
      await completePublicFormViaUi(publicPage, {
        publicUrl,
        formName,
        textLabel: "Nome completo",
        textValue: answerName,
        fileLabel: "Documento de identidade",
        fileName,
        fileBytes: pdfBytes,
      });

      await expect(
        publicPage.getByText(
          "Este link não pode ser reutilizado. Caso precise enviar novas informações, solicite um novo link ao escritório.",
        ),
      ).toBeVisible();
    } finally {
      await publicContext.close();
    }

    const response = await prisma.formResponse.findFirstOrThrow({
      where: { matterId },
      select: {
        id: true,
        organizationId: true,
        collectionLinkId: true,
        matterId: true,
        formVersionId: true,
        answers: true,
      },
    });
    expect(response.organizationId).toBe(organization.organizationId);
    expect(response.collectionLinkId).toBe(link.id);
    expect(response.formVersionId).toBe(link.formVersionId);

    const uploadedFile = await prisma.uploadedFile.findFirstOrThrow({
      where: { responseId: response.id },
      select: {
        id: true,
        organizationId: true,
        collectionLinkId: true,
        responseId: true,
        storageKey: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        status: true,
        scanStatus: true,
      },
    });
    expect(uploadedFile).toMatchObject({
      organizationId: organization.organizationId,
      collectionLinkId: link.id,
      responseId: response.id,
      originalName: fileName,
      mimeType: "application/pdf",
      sizeBytes: pdfBytes.byteLength,
      status: "CONFIRMADO",
      scanStatus: "NAO_VERIFICADO",
    });
    expect(uploadedFile.storageKey).toBe(
      `${organization.organizationId}/${uploadedFile.id}`,
    );
    expect(uploadedFile.storageKey).not.toContain(fileName);

    const answers = response.answers as Record<string, unknown>;
    expect(Object.keys(answers)).toHaveLength(2);
    expect(Object.values(answers)).toContain(answerName);
    const answerFileIds = Object.values(answers).find(Array.isArray);
    expect(answerFileIds).toEqual([uploadedFile.id]);

    await page.goto(matterUrl);
    await expect(
      page.getByText("Respostas e documentos", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText(answerName, { exact: true })).toBeVisible();
    await expect(
      page.getByText(fileName, { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText(/Status: Não verificado/)).toBeVisible();
    await expect(
      page.getByText(
        /Aviso: este arquivo ainda não passou por verificação antivírus\./,
      ),
    ).toBeVisible();
    await expect(
      page.locator("span", { hasText: /^Concluído$/ }),
    ).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Baixar" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(fileName);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const downloadedBytes = await readFile(downloadedPath as string);
    expect(downloadedBytes.equals(pdfBytes)).toBe(true);

    await expect
      .poll(async () =>
        prisma.auditLog.count({
          where: {
            organizationId: organization.organizationId,
            entityType: "file",
            entityId: uploadedFile.id,
            action: "file.downloaded",
          },
        }),
      )
      .toBe(1);

    const audits = await prisma.auditLog.findMany({
      where: { organizationId: organization.organizationId },
      select: { action: true, entityType: true, changedFields: true },
    });
    const actions = audits.map((audit) => audit.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "client.created",
        "matter.created",
        "form.created",
        "form.published",
        "collection_link.created",
        "submission.received",
        "file.downloaded",
      ]),
    );
    const serializedAudits = JSON.stringify(audits);
    expect(serializedAudits).not.toContain(answerName);
    expect(serializedAudits).not.toContain(fileName);
  } finally {
    await prisma.$disconnect();
  }
});
