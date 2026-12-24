import { expect, test } from "@playwright/test";

test("exibe a landing page com título e atalhos de cadastro", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: /Colete dados e documentos sem perseguir o cliente no WhatsApp/i,
      level: 1,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Criar meu escritório" }).first(),
  ).toBeVisible();
});

test("revela as seções e acompanha o progresso ao rolar", async ({ page }) => {
  await page.goto("/");

  const sectionTitle = page.getByRole("heading", {
    name: "Do primeiro contato ao dossiê",
  });
  await expect(sectionTitle).not.toHaveAttribute("data-reveal-visible", "true");

  await sectionTitle.scrollIntoViewIfNeeded();
  await expect(sectionTitle).toHaveAttribute("data-reveal-visible", "true");

  const progress = await page.evaluate(() =>
    Number(
      document.documentElement.style.getPropertyValue("--scroll-progress"),
    ),
  );
  expect(progress).toBeGreaterThan(0);
});
