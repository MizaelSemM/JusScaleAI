import { expect, test } from "@playwright/test";

test("exibe o título na página inicial", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "JusScale AI" }),
  ).toBeVisible();
});
