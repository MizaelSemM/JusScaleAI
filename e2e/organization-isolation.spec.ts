import { expect, test } from "@playwright/test";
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
  uniqueIpv4,
  uniqueSuffix,
} from "./support/collection";

test.describe("isolamento entre organizações", () => {
  test("org B não acessa cliente, atendimento, formulário, link, respostas nem arquivos de org A", async ({
    page,
    browser,
  }) => {
    test.setTimeout(120_000);
    const suffix = uniqueSuffix();
    const prisma = createE2ePrismaClient();

    try {
      // ===== Org A: fluxo completo via UI =====
      const signupEmailA = e2eEmail(`isolamento-a-${suffix}`);
      const clientNameA = `Cliente A ${suffix}`;
      const matterTitleA = `Atendimento A ${suffix}`;
      const formNameA = `Formulário A ${suffix}`;
      const pdfBytes = minimalPdfBytes();

      await signupViaUi(page, {
        name: `Advogado A ${suffix}`,
        organizationName: e2eMarkerName(`Isolamento Org A ${suffix}`),
        email: signupEmailA,
      });

      const { clientUrl: clientUrlA } = await createClientViaUi(page, {
        name: clientNameA,
        email: `cliente-a-${suffix}@exemplo.com`,
      });

      await page.goto(clientUrlA);
      const { matterId: matterIdA, matterUrl: matterUrlA } =
        await createMatterViaUi(page, {
          clientName: clientNameA,
          title: matterTitleA,
          area: "Cível",
        });

      const { formUrl: formUrlA } = await createPublishedFormViaUi(page, {
        name: formNameA,
        fields: [
          { type: "TEXTO_CURTO", label: "Nome completo", required: true },
          { type: "ARQUIVO", label: "Documento", required: true },
        ],
      });

      await page.goto(matterUrlA);
      const { publicUrl: publicUrlA } = await createCollectionLinkViaUi(page, {
        formName: formNameA,
        validityDays: 7,
      });

      // Resposta pública com arquivo (org A).
      const publicContext = await browser.newContext({
        extraHTTPHeaders: { "x-forwarded-for": uniqueIpv4() },
      });
      const publicPage = await publicContext.newPage();
      await completePublicFormViaUi(publicPage, {
        publicUrl: publicUrlA,
        formName: formNameA,
        textLabel: "Nome completo",
        textValue: `Cliente Sigiloso A ${suffix}`,
        fileLabel: "Documento",
        fileName: `documento-a-${suffix}.pdf`,
        fileBytes: pdfBytes,
      });
      await publicContext.close();

      // Identidade da organização A e fileId via banco dedicado.
      const organizationA = await prisma.membership.findFirstOrThrow({
        where: { user: { email: signupEmailA } },
        select: { organizationId: true },
      });
      const orgIdA = organizationA.organizationId;

      const uploadedFileA = await prisma.uploadedFile.findFirstOrThrow({
        where: { collectionLink: { matterId: matterIdA } },
        select: { id: true, organizationId: true },
      });
      const fileIdA = uploadedFileA.id;

      // ===== Org B: contexto de navegador separado, criado via UI =====
      const bContext = await browser.newContext({
        extraHTTPHeaders: { "x-forwarded-for": uniqueIpv4() },
      });
      try {
        const bPage = await bContext.newPage();

        await signupViaUi(bPage, {
          name: `Advogado B ${suffix}`,
          organizationName: e2eMarkerName(`Isolamento Org B ${suffix}`),
          email: e2eEmail(`isolamento-b-${suffix}`),
        });

        const clientPathA = new URL(clientUrlA).pathname;
        const matterPathA = new URL(matterUrlA).pathname;
        const formPathA = new URL(formUrlA).pathname;

        // Sem ?org=, B usa a própria organização: o filtro de tenant não
        // encontra os recursos de A (páginas de not found).
        await bPage.goto(clientPathA);
        await expect(
          bPage.getByText("Cliente não encontrado", { exact: true }),
        ).toBeVisible();

        await bPage.goto(matterPathA);
        await expect(
          bPage.getByText("Atendimento não encontrado", { exact: true }),
        ).toBeVisible();

        await bPage.goto(formPathA);
        await expect(
          bPage.getByText("Formulário não encontrado", { exact: true }),
        ).toBeVisible();

        // Com ?org= da organização A, o membro de B não tem acesso: bloqueado
        // pelo seletor de organização, sem renderizar os dados de A.
        await bPage.goto(clientUrlA);
        await expect(
          bPage.getByText("Você não tem acesso a esta organização."),
        ).toBeVisible();
        await expect(bPage.getByText(clientNameA, { exact: true })).toHaveCount(
          0,
        );

        // Link público de A já respondido: resposta uniforme, sem vazar dados.
        const linkResponse = await bContext.request.get(publicUrlA);
        expect(linkResponse.status()).toBe(200);
        const linkBody = await linkResponse.text();
        expect(linkBody).toContain("Link indisponível");
        expect(linkBody).not.toContain(formNameA);
        expect(linkBody).not.toContain(clientNameA);
        expect(linkBody).not.toContain(`Isolamento Org A ${suffix}`);

        // ===== /api/arquivos/[fileId] de A chamado por B =====
        const originA = new URL(publicUrlA).origin;
        const fileApiA = `${originA}/api/arquivos/${fileIdA}`;

        // Sem ?org=: sessão ativa de B (org B) → arquivo não encontrado.
        const downloadNoOrg = await bContext.request.get(fileApiA, {
          maxRedirects: 0,
        });
        expect(downloadNoOrg.status()).toBe(404);
        expect(downloadNoOrg.headers()["location"]).toBeUndefined();
        const bodyNoOrg = await downloadNoOrg.text();
        expect(bodyNoOrg).not.toMatch(/https?:\/\//); // sem URL assinada

        // Com ?org=orgA: B tenta forçar a org de A → proibido.
        const downloadWithOrgA = await bContext.request.get(
          `${fileApiA}?org=${encodeURIComponent(orgIdA)}`,
          { maxRedirects: 0 },
        );
        expect(downloadWithOrgA.status()).toBe(403);
        expect(downloadWithOrgA.headers()["location"]).toBeUndefined();

        // Respostas de erro mantêm headers de download seguro.
        for (const denied of [downloadNoOrg, downloadWithOrgA]) {
          expect(denied.headers()["x-content-type-options"]).toBe("nosniff");
          expect(denied.headers()["cache-control"]).toBe(
            "private, no-store, max-age=0",
          );
        }

        // Sem auditoria file.downloaded para o arquivo alheio de A.
        const auditAlien = await prisma.auditLog.count({
          where: {
            entityType: "file",
            entityId: fileIdA,
            action: "file.downloaded",
          },
        });
        expect(auditAlien).toBe(0);

        // ===== Org A continua baixando o próprio arquivo =====
        const downloadA = await page.context().request.get(fileApiA, {
          maxRedirects: 0,
        });
        expect(downloadA.status()).toBe(302);
        const locationA = downloadA.headers()["location"] as string;
        expect(locationA).toBeTruthy();

        // Redirect aponta para URL assinada de curta duração com attachment.
        const signedUrl = new URL(locationA);
        expect(signedUrl.pathname).toContain("/api/e2e-storage/");
        expect(signedUrl.searchParams.get("sig")).toBeTruthy();
        expect(signedUrl.searchParams.get("disposition")).toContain(
          "attachment",
        );
        const expSeconds = Number(signedUrl.searchParams.get("exp"));
        const nowSeconds = Math.floor(Date.now() / 1000);
        expect(expSeconds).toBeGreaterThan(nowSeconds);
        expect(expSeconds).toBeLessThanOrEqual(nowSeconds + 61);

        // A baixa de fato os bytes originais do próprio arquivo.
        const downloadedA = await page.context().request.get(locationA);
        expect(downloadedA.status()).toBe(200);
        expect((await downloadedA.body()).equals(pdfBytes)).toBe(true);

        // Auditoria file.downloaded registrada para org A.
        await expect
          .poll(async () =>
            prisma.auditLog.count({
              where: {
                organizationId: orgIdA,
                entityType: "file",
                entityId: fileIdA,
                action: "file.downloaded",
              },
            }),
          )
          .toBe(1);

        const auditA = await prisma.auditLog.findMany({
          where: {
            organizationId: orgIdA,
            entityType: "file",
            entityId: fileIdA,
            action: "file.downloaded",
          },
          select: { action: true, changedFields: true, metadata: true },
        });
        expect(auditA).toHaveLength(1);
        expect(JSON.stringify(auditA)).not.toContain(
          `Cliente Sigiloso A ${suffix}`,
        );
        expect(JSON.stringify(auditA)).not.toContain(
          `documento-a-${suffix}.pdf`,
        );
      } finally {
        await bContext.close();
      }
    } finally {
      await prisma.$disconnect();
    }
  });
});
