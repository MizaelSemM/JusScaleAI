import { randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { e2eEmail, e2eMarkerName } from "../../tests/helpers/e2e-db";

export const E2E_PASSWORD = "E2e!Passw0rd#2026";

export function uniqueSuffix(): string {
  return randomUUID().replace(/-/g, "").slice(0, 10);
}

/**
 * IP sintético único dentro da faixa de benchmark (198.18.0.0/15) para isolar
 * contadores de rate limit entre testes executados em paralelo.
 */
export function uniqueIpv4(): string {
  const [first, second] = randomBytes(2);
  return `198.18.${first}.${second === 0 ? 1 : second}`;
}

export function minimalPdfBytes(): Buffer {
  return Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "utf8");
}

export async function signupViaUi(
  page: Page,
  input: {
    name: string;
    organizationName: string;
    email: string;
    password?: string;
  },
): Promise<void> {
  await page.goto("/cadastro");
  await page.getByLabel("Seu nome").fill(input.name);
  await page.getByLabel("Nome do escritório").fill(input.organizationName);
  await page.getByLabel("E-mail").fill(input.email);
  await page.getByLabel("Senha").fill(input.password ?? E2E_PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();

  await page.waitForURL((url) => url.pathname === "/dashboard");
  await expect(
    page.getByRole("heading", { name: `Olá, ${input.name}`, level: 1 }),
  ).toBeVisible();
  await expect(page.getByText(input.organizationName)).toBeVisible();
}

export async function createClientViaUi(
  page: Page,
  input: {
    name: string;
    email?: string;
    phone?: string;
    notes?: string;
  },
): Promise<{ clientId: string; clientUrl: string }> {
  await page.getByRole("link", { name: "Clientes", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/clientes");
  await page.getByRole("link", { name: "Novo cliente" }).click();
  await page.waitForURL((url) => url.pathname === "/clientes/novo");

  await page.getByLabel("Nome completo").fill(input.name);
  if (input.email) {
    await page.getByLabel("E-mail").fill(input.email);
  }
  if (input.phone) {
    await page.getByLabel("Telefone").fill(input.phone);
  }
  if (input.notes) {
    await page.getByLabel("Observações").fill(input.notes);
  }

  await page.getByRole("button", { name: "Cadastrar cliente" }).click();
  await page.waitForURL((url) => /^\/clientes\/[^/]+$/.test(url.pathname));
  await expect(
    page.getByRole("heading", { name: input.name, level: 1 }),
  ).toBeVisible();

  const url = new URL(page.url());
  return {
    clientId: url.pathname.split("/").pop() as string,
    clientUrl: page.url(),
  };
}

export async function createMatterViaUi(
  page: Page,
  input: {
    clientName: string;
    title: string;
    area?: string;
    description?: string;
  },
): Promise<{ matterId: string; matterUrl: string }> {
  await page.getByRole("link", { name: "Novo atendimento" }).click();
  await page.waitForURL((url) => url.pathname === "/atendimentos/novo");
  await expect(page.getByText(input.clientName).first()).toBeVisible();

  await page.getByLabel("Título do atendimento").fill(input.title);
  if (input.area) {
    await page.getByLabel("Área").fill(input.area);
  }
  if (input.description) {
    await page.getByLabel("Descrição").fill(input.description);
  }

  await page.getByRole("button", { name: "Criar atendimento" }).click();
  await page.waitForURL(
    (url) =>
      /^\/atendimentos\/[^/]+$/.test(url.pathname) &&
      url.pathname !== "/atendimentos/novo",
  );
  await expect(
    page.getByRole("heading", { name: input.title, level: 1 }),
  ).toBeVisible();

  const url = new URL(page.url());
  return {
    matterId: url.pathname.split("/").pop() as string,
    matterUrl: page.url(),
  };
}

export type FormFieldInput = {
  type: "TEXTO_CURTO" | "TEXTO_LONGO" | "ARQUIVO";
  label: string;
  required?: boolean;
};

export async function createPublishedFormViaUi(
  page: Page,
  input: {
    name: string;
    description?: string;
    area?: string;
    fields: FormFieldInput[];
  },
): Promise<{ formId: string; formUrl: string }> {
  await page.getByRole("link", { name: "Formulários", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/formularios");
  await page.getByRole("link", { name: "Novo formulário" }).click();
  await page.waitForURL((url) => url.pathname === "/formularios/novo");

  await page.getByLabel("Nome do formulário").fill(input.name);
  if (input.area) {
    await page.getByLabel(/^Área jurídica/).fill(input.area);
  }
  if (input.description) {
    await page.getByLabel(/^Descrição/).fill(input.description);
  }

  for (const [index, field] of input.fields.entries()) {
    await page.getByRole("button", { name: "Adicionar campo" }).click();
    const fieldCard = page.locator("li").filter({
      has: page.locator("span", {
        hasText: new RegExp(`^Campo ${index + 1}$`),
      }),
    });
    await expect(fieldCard).toBeVisible();
    await fieldCard.locator("select").selectOption(field.type);
    await fieldCard.getByLabel("Rótulo", { exact: true }).fill(field.label);
    if (field.required) {
      await fieldCard.getByLabel("Campo obrigatório").check();
    }
  }

  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(
    (url) =>
      /^\/formularios\/[^/]+$/.test(url.pathname) &&
      url.pathname !== "/formularios/novo",
  );
  await expect(
    page.getByRole("heading", { name: input.name, level: 1 }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Publicar formulário" }).click();
  await expect(
    page.getByRole("main").getByText("Publicado", { exact: true }),
  ).toBeVisible();

  const url = new URL(page.url());
  return {
    formId: url.pathname.split("/").pop() as string,
    formUrl: page.url(),
  };
}

export async function createCollectionLinkViaUi(
  page: Page,
  input: {
    formName: string;
    validityDays?: number;
  },
): Promise<{ token: string; publicUrl: string }> {
  const formSelect = page.locator("#collection-form");
  await expect(formSelect).toBeVisible();

  const optionValue = await formSelect
    .locator("option")
    .filter({ hasText: input.formName })
    .first()
    .getAttribute("value");
  expect(optionValue).toBeTruthy();
  await formSelect.selectOption(optionValue as string);

  if (input.validityDays !== undefined) {
    await page.getByLabel("Validade (dias)").fill(String(input.validityDays));
  }

  await page.getByRole("button", { name: "Gerar link" }).click();

  const code = page.locator("code").filter({ hasText: /\/c\// });
  await expect(code).toBeVisible();
  const publicUrl = (await code.innerText()).trim();
  const parsed = new URL(publicUrl);
  expect(parsed.pathname.startsWith("/c/")).toBe(true);

  return {
    token: decodeURIComponent(parsed.pathname.slice("/c/".length)),
    publicUrl,
  };
}

export type CollectionFixtureInput = {
  suffix: string;
  accountKey: string;
  label: string;
  formFields: FormFieldInput[];
  formDescription?: string;
  formArea?: string;
};

export type CollectionFixture = {
  organizationName: string;
  signupEmail: string;
  userName: string;
  clientName: string;
  clientId: string;
  clientUrl: string;
  matterTitle: string;
  matterId: string;
  matterUrl: string;
  formName: string;
  formId: string;
  formUrl: string;
};

export async function setupCollectionFixtureViaUi(
  page: Page,
  input: CollectionFixtureInput,
): Promise<CollectionFixture> {
  const { suffix } = input;
  const organizationName = e2eMarkerName(`${input.label} ${suffix}`);
  const signupEmail = e2eEmail(input.accountKey);
  const userName = `Advogado E2E ${suffix}`;
  const clientName = `Cliente E2E ${suffix}`;
  const matterTitle = `Atendimento E2E ${suffix}`;
  const formName = `Formulário E2E ${suffix}`;

  await signupViaUi(page, {
    name: userName,
    organizationName,
    email: signupEmail,
  });

  const { clientId, clientUrl } = await createClientViaUi(page, {
    name: clientName,
    email: `cliente-${suffix}@exemplo.com`,
    phone: "(11) 91234-5678",
  });

  await page.goto(clientUrl);
  await expect(
    page.getByRole("heading", { name: clientName, level: 1 }),
  ).toBeVisible();

  const { matterId, matterUrl } = await createMatterViaUi(page, {
    clientName,
    title: matterTitle,
    area: "Cível",
    description: "Atendimento criado pelo fluxo E2E.",
  });

  const { formId, formUrl } = await createPublishedFormViaUi(page, {
    name: formName,
    description: input.formDescription ?? "Formulário criado pelo fluxo E2E.",
    area: input.formArea ?? "Cível",
    fields: input.formFields,
  });

  await page.goto(matterUrl);

  return {
    organizationName,
    signupEmail,
    userName,
    clientName,
    clientId,
    clientUrl,
    matterTitle,
    matterId,
    matterUrl,
    formName,
    formId,
    formUrl,
  };
}

export async function completePublicFormViaUi(
  page: Page,
  input: {
    publicUrl: string;
    formName: string;
    textLabel: string;
    textValue: string;
    fileLabel?: string;
    fileName?: string;
    fileBytes?: Buffer;
    mimeType?: string;
  },
): Promise<void> {
  await page.goto(input.publicUrl);
  await expect(
    page.getByRole("heading", {
      name: "Formulário de coleta de dados",
      level: 1,
    }),
  ).toBeVisible();
  await expect(page.getByText(input.formName).first()).toBeVisible();

  await page.getByLabel(input.textLabel).fill(input.textValue);

  if (input.fileLabel && input.fileName && input.fileBytes) {
    await page.getByLabel(input.fileLabel).setInputFiles({
      name: input.fileName,
      mimeType: input.mimeType ?? "application/pdf",
      buffer: input.fileBytes,
    });

    await expect(page.getByText("Enviado", { exact: true })).toBeVisible({
      timeout: 30_000,
    });
  }

  await page.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(
    page.getByText("Respostas enviadas", { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
}
