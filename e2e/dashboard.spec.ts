import { expect, test } from "@playwright/test";
import { e2eEmail, e2eMarkerName } from "../tests/helpers/e2e-db";
import {
  createClientViaUi,
  createMatterViaUi,
  signupViaUi,
  uniqueSuffix,
} from "./support/collection";

test("Painel mostra estado vazio, totais/recentes com dados e não fica vazio só com arquivados", async ({
  page,
}) => {
  test.setTimeout(90_000);

  const suffix = uniqueSuffix();
  const organizationName = e2eMarkerName(`Painel ${suffix}`);
  const signupEmail = e2eEmail(`painel-${suffix}`);
  const userName = `Advogado Painel E2E ${suffix}`;
  const clientName = `Cliente Painel E2E ${suffix}`;
  const matterTitle = `Atendimento Painel E2E ${suffix}`;

  await signupViaUi(page, {
    name: userName,
    organizationName,
    email: signupEmail,
  });

  await expect(
    page.getByText("Seu painel está vazio", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Clientes ativos", { exact: true })).toHaveCount(
    0,
  );

  const { clientId, clientUrl } = await createClientViaUi(page, {
    name: clientName,
  });
  const { matterId, matterUrl } = await createMatterViaUi(page, {
    clientName,
    title: matterTitle,
  });

  await page.getByRole("link", { name: "Painel", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/dashboard");

  await expect(
    page.getByText("Seu painel está vazio", { exact: true }),
  ).toHaveCount(0);

  const clientsTotalCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: "Clientes ativos" });
  const mattersTotalCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: "Atendimentos ativos" });

  await expect(clientsTotalCard.locator('[data-slot="card-title"]')).toHaveText(
    "1",
  );
  await expect(mattersTotalCard.locator('[data-slot="card-title"]')).toHaveText(
    "1",
  );

  const recentClientsCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: "Clientes recentes" });
  const clientLink = recentClientsCard.getByRole("link", {
    name: clientName,
  });
  await expect(clientLink).toBeVisible();
  await expect(clientLink).toHaveAttribute(
    "href",
    new RegExp(`/clientes/${clientId}`),
  );

  const recentMattersCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: "Atendimentos recentes" });
  const matterLink = recentMattersCard.getByRole("link", {
    name: matterTitle,
  });
  await expect(matterLink).toBeVisible();
  await expect(matterLink).toHaveAttribute(
    "href",
    new RegExp(`/atendimentos/${matterId}`),
  );
  await expect(recentMattersCard).toContainText(clientName);
  await expect(recentMattersCard).toContainText("Aberto");

  await page.goto(matterUrl);
  await page.getByRole("button", { name: "Arquivar atendimento" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Atendimento arquivado em" }),
  ).toBeVisible();

  await page.goto(clientUrl);
  await page.getByRole("button", { name: "Arquivar cliente" }).click();
  await page.waitForURL((url) => url.pathname === "/clientes");

  await page.getByRole("link", { name: "Painel", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/dashboard");

  await expect(
    page.getByText("Seu painel está vazio", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: "Clientes ativos" })
      .locator('[data-slot="card-title"]'),
  ).toHaveText("0");
  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: "Atendimentos ativos" })
      .locator('[data-slot="card-title"]'),
  ).toHaveText("0");
  await expect(
    page.locator('[data-slot="card"]').filter({ hasText: "Clientes recentes" }),
  ).toContainText("Nenhum cliente ativo.");
  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: "Atendimentos recentes" }),
  ).toContainText("Nenhum atendimento recente.");
});
