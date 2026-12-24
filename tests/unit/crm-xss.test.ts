import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResponsesSection } from "@/app/(app)/atendimentos/[id]/responses-section";

const XSS_PAYLOADS = [
  '<script>alert("xss")</script>',
  "<img src=x onerror=alert(1)>",
  '" onmouseover="alert(1)',
  "</dd><script>alert('quebrou')</script>",
  "<svg/onload=alert(1)>",
];

function collectSourceFiles(dir: string, extensions: string[]): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath, extensions));
      continue;
    }
    if (extensions.some((extension) => entry.name.endsWith(extension))) {
      files.push(fullPath);
    }
  }

  return files;
}

describe("XSS no CRM — respostas e nomes de arquivo", () => {
  it("escapa payloads em respostas, rótulos, nomes e metadados", () => {
    const [scriptPayload, imgPayload, attrPayload, closeTagPayload] =
      XSS_PAYLOADS as [string, string, string, string];

    const markup = renderToStaticMarkup(
      createElement(ResponsesSection, {
        organizationId: "org-1",
        response: {
          id: "resp-1",
          submittedAt: new Date("2026-12-22T12:00:00.000Z"),
          formName: scriptPayload,
          formVersion: 1,
          fields: [
            {
              fieldId: "nome",
              label: imgPayload,
              type: "TEXTO_CURTO",
              required: true,
              options: [],
              value: scriptPayload,
            },
            {
              fieldId: "relato",
              label: "Relato",
              type: "TEXTO_LONGO",
              required: false,
              options: [],
              value: `${closeTagPayload}\n${attrPayload}`,
            },
            {
              fieldId: "arquivo",
              label: "Documento",
              type: "ARQUIVO",
              required: false,
              options: [],
              value: ["file-1", "file-2"],
            },
          ],
        },
        files: [
          {
            id: "file-1",
            fieldId: "arquivo",
            fieldLabel: imgPayload,
            originalName: scriptPayload,
            mimeType: "application/pdf",
            sizeBytes: 1234,
            scanStatus: "NAO_VERIFICADO",
            createdAt: new Date("2026-12-22T12:00:00.000Z"),
            confirmedAt: new Date("2026-12-22T12:00:00.000Z"),
          },
          {
            id: "file-2",
            fieldId: "arquivo",
            fieldLabel: "Outro",
            originalName: attrPayload,
            mimeType: "application/pdf",
            sizeBytes: 4321,
            scanStatus: "LIMPO",
            createdAt: new Date("2026-12-22T12:00:00.000Z"),
            confirmedAt: new Date("2026-12-22T12:00:00.000Z"),
          },
        ],
      }),
    );

    // Nenhuma tag/atributo controlado pelo cliente foi interpretado como HTML.
    expect(markup).not.toContain('<script>alert("xss")</script>');
    expect(markup).not.toContain("<img src=x onerror=alert(1)>");
    expect(markup).not.toContain("<svg/onload=alert(1)>");
    expect(markup).not.toContain('" onmouseover="alert(1)');
    expect(markup).not.toContain("</dd><script>");

    // Os payloads aparecem apenas escapados.
    expect(markup).toContain("&lt;script&gt;alert(");
    expect(markup).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(markup).toContain("&quot; onmouseover=&quot;alert(1)");
    expect(markup).toContain("&lt;/dd&gt;&lt;script&gt;");

    // Links de download não usam dados do cliente como destino.
    expect(markup).toContain('href="/api/arquivos/file-1?org=org-1"');
    expect(markup).toContain('href="/api/arquivos/file-2?org=org-1"');
    expect(markup).not.toContain("javascript:");
  });

  it("não usa dangerouslySetInnerHTML em app/, components/, server/ nem lib/", () => {
    const root = process.cwd();
    const files = [
      ...collectSourceFiles(path.join(root, "app"), [".ts", ".tsx"]),
      ...collectSourceFiles(path.join(root, "components"), [".ts", ".tsx"]),
      ...collectSourceFiles(path.join(root, "server"), [".ts", ".tsx"]),
      ...collectSourceFiles(path.join(root, "lib"), [".ts", ".tsx"]),
    ];

    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((file) =>
      readFileSync(file, "utf8").includes("dangerouslySetInnerHTML"),
    );
    expect(offenders).toEqual([]);
  });
});
