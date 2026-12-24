import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { hashCollectionToken } from "../lib/collection-token";
import { UPLOAD_MAX_FILE_SIZE_BYTES } from "../lib/storage/types";
import { createE2ePrismaClient } from "../tests/helpers/e2e-db";
import {
  completePublicFormViaUi,
  createCollectionLinkViaUi,
  minimalPdfBytes,
  setupCollectionFixtureViaUi,
  uniqueIpv4,
  uniqueSuffix,
} from "./support/collection";

function assertPublicSecurityHeaders(headers: Record<string, string>) {
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-robots-tag"]).toBe("noindex, nofollow");
  expect(headers["cache-control"]).toBe("no-store");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
}

function extractCspNonce(csp: string): string {
  const match = /'nonce-([^']+)'/.exec(csp);
  expect(match?.[1], "CSP deve conter nonce por request").toBeTruthy();
  return match?.[1] as string;
}

test.describe("segurança pública da coleta", () => {
  test("links inválidos, expirados, revogados e respondidos têm resposta uniforme", async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    const suffix = uniqueSuffix();
    const prisma = createE2ePrismaClient();
    const publicContext = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": uniqueIpv4() },
    });

    try {
      const fixture = await setupCollectionFixtureViaUi(page, {
        suffix,
        accountKey: `uniformidade-${suffix}`,
        label: "Uniformidade",
        formFields: [
          { type: "TEXTO_CURTO", label: "Nome completo", required: true },
        ],
      });

      const expired = await createCollectionLinkViaUi(page, {
        formName: fixture.formName,
      });
      await prisma.collectionLink.update({
        where: { tokenHash: hashCollectionToken(expired.token) },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });

      await page.goto(fixture.matterUrl);
      await expect(
        page.locator("span", { hasText: /^Expirado$/ }),
      ).toBeVisible();

      const revoked = await createCollectionLinkViaUi(page, {
        formName: fixture.formName,
      });
      await page.reload();
      await page.getByRole("button", { name: "Revogar" }).click();
      await expect(
        page.locator("span", { hasText: /^Revogado$/ }),
      ).toBeVisible();

      await page.goto(fixture.matterUrl);
      const responded = await createCollectionLinkViaUi(page, {
        formName: fixture.formName,
      });

      const publicPage = await publicContext.newPage();
      const answerName = `Resposta Sigilosa ${suffix}`;
      await completePublicFormViaUi(publicPage, {
        publicUrl: responded.publicUrl,
        formName: fixture.formName,
        textLabel: "Nome completo",
        textValue: answerName,
      });

      const origin = new URL(responded.publicUrl).origin;
      const invalidToken = `token-invalido-${suffix}`;
      const cases = [
        { name: "inválido", url: `${origin}/c/${invalidToken}` },
        { name: "expirado", url: expired.publicUrl },
        { name: "revogado", url: revoked.publicUrl },
        { name: "respondido", url: responded.publicUrl },
      ];

      let baselineText: string | null = null;

      for (const current of cases) {
        const response = await publicPage.goto(current.url);
        expect(response?.status(), current.name).toBe(200);
        await expect(
          publicPage.getByText("Link indisponível", { exact: true }),
        ).toBeVisible();
        await expect(
          publicPage.getByText(
            "Este link de coleta não está mais disponível. Solicite um novo link ao escritório responsável.",
            { exact: true },
          ),
        ).toBeVisible();

        const mainText = await publicPage.getByRole("main").innerText();
        if (baselineText === null) {
          baselineText = mainText;
        } else {
          expect(mainText, current.name).toBe(baselineText);
        }

        expect(mainText).not.toContain(fixture.formName);
        expect(mainText).not.toContain(fixture.clientName);
        expect(mainText).not.toContain(fixture.organizationName);
        expect(mainText).not.toContain(answerName);
        expect(mainText).not.toContain(invalidToken);
      }
    } finally {
      await publicContext.close();
      await prisma.$disconnect();
    }
  });

  test("valida upload no cliente e rejeita arquivo forjado no servidor", async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    const suffix = uniqueSuffix();
    const prisma = createE2ePrismaClient();
    const publicContext = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": uniqueIpv4() },
    });

    try {
      const fixture = await setupCollectionFixtureViaUi(page, {
        suffix,
        accountKey: `upload-${suffix}`,
        label: "Upload",
        formFields: [
          { type: "ARQUIVO", label: "Documento de identidade", required: true },
        ],
      });

      const linkCreated = await createCollectionLinkViaUi(page, {
        formName: fixture.formName,
      });
      const link = await prisma.collectionLink.findUniqueOrThrow({
        where: { tokenHash: hashCollectionToken(linkCreated.token) },
        select: { id: true, organizationId: true },
      });

      const publicPage = await publicContext.newPage();
      await publicPage.goto(linkCreated.publicUrl);
      await expect(
        publicPage.getByRole("heading", {
          name: "Formulário de coleta de dados",
          level: 1,
        }),
      ).toBeVisible();

      const fileInput = publicPage.locator('input[type="file"]');

      await fileInput.setInputFiles({
        name: `programa-${suffix}.exe`,
        mimeType: "application/octet-stream",
        buffer: Buffer.from("MZ"),
      });
      await expect(
        publicPage.getByText(
          "Tipo de arquivo não permitido. Use: pdf, jpg, jpeg, png, webp, docx, xlsx, txt.",
          { exact: true },
        ),
      ).toBeVisible();

      await fileInput.setInputFiles({
        name: `vazio-${suffix}.pdf`,
        mimeType: "application/pdf",
        buffer: Buffer.alloc(0),
      });
      await expect(
        publicPage.getByText("O arquivo está vazio.", { exact: true }),
      ).toBeVisible();

      await fileInput.setInputFiles({
        name: `grande-${suffix}.pdf`,
        mimeType: "application/pdf",
        buffer: Buffer.alloc(UPLOAD_MAX_FILE_SIZE_BYTES + 1),
      });
      await expect(
        publicPage.getByText("Cada arquivo pode ter no máximo 10.0 MB.", {
          exact: true,
        }),
      ).toBeVisible();

      expect(
        await prisma.uploadedFile.count({
          where: { collectionLinkId: link.id },
        }),
      ).toBe(0);

      const forgedName = `forjado-${suffix}.pdf`;
      await fileInput.setInputFiles({
        name: forgedName,
        mimeType: "application/pdf",
        buffer: Buffer.from("isto não é um arquivo PDF"),
      });
      await expect(
        publicPage.getByText(
          "Arquivo rejeitado na verificação. Envie outro arquivo válido.",
          { exact: true },
        ),
      ).toBeVisible({ timeout: 30_000 });

      const forgedRow = await prisma.uploadedFile.findFirstOrThrow({
        where: { collectionLinkId: link.id },
      });
      expect(forgedRow).toMatchObject({
        organizationId: link.organizationId,
        originalName: forgedName,
        status: "PENDENTE",
        scanStatus: "NAO_VERIFICADO",
        responseId: null,
      });

      await publicPage
        .getByRole("button", { name: "Enviar respostas" })
        .click();
      await expect(
        publicPage.getByText("Remova o arquivo com erro antes de enviar.", {
          exact: true,
        }),
      ).toBeVisible();
      expect(
        await prisma.formResponse.count({
          where: { collectionLinkId: link.id },
        }),
      ).toBe(0);

      await publicPage.getByRole("button", { name: "Remover" }).click();
      const validName = `valido-${suffix}.pdf`;
      const pdfBytes = minimalPdfBytes();
      await fileInput.setInputFiles({
        name: validName,
        mimeType: "application/pdf",
        buffer: pdfBytes,
      });
      await expect(
        publicPage.getByText("Enviado", { exact: true }),
      ).toBeVisible({ timeout: 30_000 });

      await publicPage
        .getByRole("button", { name: "Enviar respostas" })
        .click();
      await expect(
        publicPage.getByText("Respostas enviadas", { exact: true }),
      ).toBeVisible({ timeout: 15_000 });

      const confirmed = await prisma.uploadedFile.findFirstOrThrow({
        where: { collectionLinkId: link.id, status: "CONFIRMADO" },
        select: {
          id: true,
          originalName: true,
          sizeBytes: true,
          responseId: true,
        },
      });
      expect(confirmed).toMatchObject({
        originalName: validName,
        sizeBytes: pdfBytes.byteLength,
      });
      expect(confirmed.responseId).toBeTruthy();

      const forgedAfter = await prisma.uploadedFile.findUniqueOrThrow({
        where: { id: forgedRow.id },
        select: { status: true, responseId: true },
      });
      expect(forgedAfter).toEqual({ status: "PENDENTE", responseId: null });

      const response = await prisma.formResponse.findUniqueOrThrow({
        where: { id: confirmed.responseId as string },
        select: { answers: true },
      });
      const answerValue = Object.values(
        response.answers as Record<string, unknown>,
      ).find(Array.isArray);
      expect(answerValue).toEqual([confirmed.id]);
    } finally {
      await publicContext.close();
      await prisma.$disconnect();
    }
  });

  test("aplica rate limit 429 com Retry-After e headers de segurança", async ({
    request,
  }) => {
    test.setTimeout(90_000);
    const suffix = uniqueSuffix();
    const ip = uniqueIpv4();
    const token = `token-rate-limit-${suffix}`;
    const headers = { "x-forwarded-for": ip };
    const url = `/c/${token}`;

    let firstCsp = "";

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const response = await request.get(url, { headers });
      expect(response.status(), `tentativa ${attempt}`).toBe(200);

      const responseHeaders = response.headers();
      assertPublicSecurityHeaders(responseHeaders);
      const csp = responseHeaders["content-security-policy"];
      expect(csp, "CSP presente").toBeTruthy();
      const nonce = extractCspNonce(csp);

      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain(
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
      );
      expect(csp).toContain(`style-src 'self' 'nonce-${nonce}'`);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("base-uri 'none'");
      expect(csp).toContain("form-action 'self'");
      expect(csp).toContain("frame-ancestors 'none'");

      const body = await response.text();
      expect(body).toContain("Link indisponível");

      if (attempt === 1) {
        firstCsp = csp;
      } else if (attempt === 2) {
        expect(csp).not.toBe(firstCsp);
      }
    }

    const blocked = await request.get(url, { headers });
    expect(blocked.status()).toBe(429);
    const blockedHeaders = blocked.headers();
    assertPublicSecurityHeaders(blockedHeaders);
    expect(blockedHeaders["content-type"]).toBe("text/plain; charset=utf-8");
    expect(blockedHeaders["retry-after"]).toMatch(/^[1-9]\d*$/);
    expect(Number(blockedHeaders["retry-after"])).toBeLessThanOrEqual(60);

    const blockedCsp = blockedHeaders["content-security-policy"];
    expect(blockedCsp).toBeTruthy();
    extractCspNonce(blockedCsp);

    const blockedBody = await blocked.text();
    expect(blockedBody).toBe(
      "Muitas tentativas. Aguarde um instante e tente novamente.",
    );
    expect(blockedBody).not.toContain(token);
  });

  test("não registra token nem PII no log do servidor", async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    const suffix = uniqueSuffix();
    const prisma = createE2ePrismaClient();
    const ip = uniqueIpv4();
    const publicContext = await browser.newContext({
      extraHTTPHeaders: { "x-forwarded-for": ip },
    });

    try {
      const fixture = await setupCollectionFixtureViaUi(page, {
        suffix,
        accountKey: `logs-${suffix}`,
        label: "Logs",
        formFields: [
          { type: "TEXTO_CURTO", label: "Nome completo", required: true },
          { type: "ARQUIVO", label: "Documento de identidade", required: true },
        ],
      });

      const linkCreated = await createCollectionLinkViaUi(page, {
        formName: fixture.formName,
      });

      const publicPage = await publicContext.newPage();
      const answerName = `Pessoa Sigilosa ${suffix}`;
      const fileName = `segredo-${suffix}.pdf`;
      await completePublicFormViaUi(publicPage, {
        publicUrl: linkCreated.publicUrl,
        formName: fixture.formName,
        textLabel: "Nome completo",
        textValue: answerName,
        fileLabel: "Documento de identidade",
        fileName,
        fileBytes: minimalPdfBytes(),
      });

      const invalidToken = `token-invalido-log-${suffix}`;
      await publicPage.goto(`/c/${invalidToken}`);
      await expect(
        publicPage.getByText("Link indisponível", { exact: true }),
      ).toBeVisible();
      await new Promise((resolve) => setTimeout(resolve, 300));

      const serverLogPath = process.env.E2E_SERVER_LOG;
      if (!serverLogPath) {
        throw new Error("E2E_SERVER_LOG não foi definido pelo Playwright.");
      }

      const serverLog = await readFile(serverLogPath, "utf8");
      expect(serverLog.length).toBeGreaterThan(0);

      const sensitiveValues: Array<[string, string]> = [
        ["token válido", linkCreated.token],
        ["token inválido", invalidToken],
        ["resposta", answerName],
        ["nome do arquivo", fileName],
        ["cliente", fixture.clientName],
        ["organização", fixture.organizationName],
        ["e-mail", fixture.signupEmail],
        ["usuário", fixture.userName],
        ["IP sintético", ip],
      ];

      for (const [label, value] of sensitiveValues) {
        expect(serverLog, `${label} não deve aparecer no log`).not.toContain(
          value,
        );
      }
    } finally {
      await publicContext.close();
      await prisma.$disconnect();
    }
  });
});
