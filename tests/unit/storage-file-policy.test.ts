import { describe, expect, it } from "vitest";
import {
  buildContentDisposition,
  detectFileSignature,
  getFileExtension,
  getMimeTypeForFileName,
  looksLikePlainText,
  matchesDeclaredFileType,
  normalizeMimeType,
  resolveAllowedFileType,
  sanitizeOriginalName,
} from "@/lib/storage/file-policy";
import {
  ALLOWED_FILE_EXTENSIONS,
  UPLOAD_MAX_FILE_SIZE_BYTES,
  UPLOAD_MAX_FILES_PER_FIELD,
  UPLOAD_MAX_FILES_PER_SUBMISSION,
  UPLOAD_MAX_SUBMISSION_SIZE_BYTES,
  DOWNLOAD_URL_MAX_TTL_SECONDS,
  UPLOAD_STALE_AFTER_HOURS,
} from "@/lib/storage/types";

const textEncoder = new TextEncoder();

const SIGNATURES = {
  pdf: textEncoder.encode("%PDF-1.7\nresto"),
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]),
  png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]),
  webp: new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]),
  zip: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
  ole: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]),
};

describe("lib/storage/types — limites padrão", () => {
  it("define os limites da tarefa 008", () => {
    expect(UPLOAD_MAX_FILE_SIZE_BYTES).toBe(10 * 1024 * 1024);
    expect(UPLOAD_MAX_SUBMISSION_SIZE_BYTES).toBe(50 * 1024 * 1024);
    expect(UPLOAD_MAX_FILES_PER_FIELD).toBe(5);
    expect(UPLOAD_MAX_FILES_PER_SUBMISSION).toBe(20);
    expect(DOWNLOAD_URL_MAX_TTL_SECONDS).toBe(60);
    expect(UPLOAD_STALE_AFTER_HOURS).toBe(24);
    expect([...ALLOWED_FILE_EXTENSIONS].sort()).toEqual(
      [
        "doc",
        "docx",
        "jpeg",
        "jpg",
        "pdf",
        "png",
        "txt",
        "webp",
        "xls",
        "xlsx",
      ].sort(),
    );
  });
});

describe("lib/storage/file-policy — extensão e MIME", () => {
  it("extrai a extensão em minúsculas e ignora casos sem extensão", () => {
    expect(getFileExtension("Documento.PDF")).toBe("pdf");
    expect(getFileExtension("arquivo.tar.gz")).toBe("gz");
    expect(getFileExtension("sem-extensao")).toBe("");
    expect(getFileExtension(".pdf")).toBe("");
    expect(getFileExtension("arquivo.")).toBe("");
    expect(getFileExtension("")).toBe("");
  });

  it("normaliza aliases de MIME e remove parâmetros", () => {
    expect(normalizeMimeType("IMAGE/JPG")).toBe("image/jpeg");
    expect(normalizeMimeType(" image/pjpeg ")).toBe("image/jpeg");
    expect(normalizeMimeType("text/plain; charset=utf-8")).toBe("text/plain");
    expect(normalizeMimeType("application/pdf; name=teste.pdf")).toBe(
      "application/pdf",
    );
  });

  it("retorna o MIME canônico para cada extensão permitida", () => {
    expect(getMimeTypeForFileName("a.pdf")).toBe("application/pdf");
    expect(getMimeTypeForFileName("a.JPG")).toBe("image/jpeg");
    expect(getMimeTypeForFileName("a.jpeg")).toBe("image/jpeg");
    expect(getMimeTypeForFileName("a.png")).toBe("image/png");
    expect(getMimeTypeForFileName("a.webp")).toBe("image/webp");
    expect(getMimeTypeForFileName("a.doc")).toBe("application/msword");
    expect(getMimeTypeForFileName("a.docx")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(getMimeTypeForFileName("a.xls")).toBe("application/vnd.ms-excel");
    expect(getMimeTypeForFileName("a.xlsx")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(getMimeTypeForFileName("a.txt")).toBe("text/plain");
    expect(getMimeTypeForFileName("a.exe")).toBeNull();
    expect(getMimeTypeForFileName("sem-extensao")).toBeNull();
  });

  it("aceita cada extensão da allowlist somente com MIME compatível", () => {
    const expectedMimes: Record<string, string> = {
      pdf: "application/pdf",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      txt: "text/plain",
    };

    for (const extension of ALLOWED_FILE_EXTENSIONS) {
      const allowed = resolveAllowedFileType({
        fileName: `arquivo.${extension}`,
        mimeType: expectedMimes[extension] ?? "",
      });

      expect(allowed, extension).not.toBeNull();
      expect(allowed?.mimeType).toBe(expectedMimes[extension]);
      expect(allowed?.canonicalExtension).toBe(
        extension === "jpeg" ? "jpg" : extension,
      );

      expect(
        resolveAllowedFileType({
          fileName: `arquivo.${extension}`,
          mimeType: "application/octet-stream",
        }),
        extension,
      ).toBeNull();
    }

    expect(
      resolveAllowedFileType({
        fileName: "script.sh",
        mimeType: "text/plain",
      }),
    ).toBeNull();
    expect(
      resolveAllowedFileType({
        fileName: "foto.jpg",
        mimeType: "image/png",
      }),
    ).toBeNull();
    expect(
      resolveAllowedFileType({
        fileName: "texto.txt",
        mimeType: "text/plain; charset=utf-8",
      })?.mimeType,
    ).toBe("text/plain");
  });
});

describe("lib/storage/file-policy — sanitização de nome", () => {
  it("remove diretórios Unix/Windows e caracteres de controle", () => {
    expect(sanitizeOriginalName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeOriginalName("C:\\Users\\Cliente\\Contrato.pdf")).toBe(
      "Contrato.pdf",
    );
    expect(sanitizeOriginalName("pasta/sub/Relatório final.pdf")).toBe(
      "Relatório final.pdf",
    );
    expect(sanitizeOriginalName("ar\u0000quivo\u001f\u007f\u0085.pdf")).toBe(
      "arquivo.pdf",
    );
  });

  it("normaliza espaços, remove pontos finais e trata nomes vazios", () => {
    expect(sanitizeOriginalName("  meu   arquivo . . ")).toBe("meu arquivo");
    expect(sanitizeOriginalName(".")).toBe("arquivo");
    expect(sanitizeOriginalName("..")).toBe("arquivo");
    expect(sanitizeOriginalName("")).toBe("arquivo");
    expect(sanitizeOriginalName("   ")).toBe("arquivo");
    expect(sanitizeOriginalName("/")).toBe("arquivo");
    expect(sanitizeOriginalName(null)).toBe("arquivo");
    expect(sanitizeOriginalName(123)).toBe("arquivo");
  });

  it("limita tamanho preservando a extensão", () => {
    const longName = `${"a".repeat(300)}.pdf`;
    const sanitized = sanitizeOriginalName(longName);

    expect(sanitized).toHaveLength(255);
    expect(sanitized.endsWith(".pdf")).toBe(true);

    const longWithoutExtension = sanitizeOriginalName("b".repeat(300));
    expect(longWithoutExtension).toHaveLength(255);
  });
});

describe("lib/storage/file-policy — magic bytes", () => {
  it("detecta assinaturas de arquivos suportados", () => {
    expect(detectFileSignature(SIGNATURES.pdf)).toBe("pdf");
    expect(detectFileSignature(SIGNATURES.jpeg)).toBe("jpeg");
    expect(detectFileSignature(SIGNATURES.png)).toBe("png");
    expect(detectFileSignature(SIGNATURES.webp)).toBe("webp");
    expect(detectFileSignature(SIGNATURES.zip)).toBe("zip");
    expect(detectFileSignature(SIGNATURES.ole)).toBe("ole");
    expect(detectFileSignature(textEncoder.encode("texto comum"))).toBeNull();
    expect(detectFileSignature(new Uint8Array([]))).toBeNull();
    expect(detectFileSignature(new Uint8Array([0x25, 0x50]))).toBeNull();
  });

  it("valida magic bytes conforme extensão declarada", () => {
    const pdf = resolveAllowedFileType({
      fileName: "a.pdf",
      mimeType: "application/pdf",
    });
    const png = resolveAllowedFileType({
      fileName: "a.png",
      mimeType: "image/png",
    });
    const txt = resolveAllowedFileType({
      fileName: "a.txt",
      mimeType: "text/plain",
    });
    const docx = resolveAllowedFileType({
      fileName: "a.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const xls = resolveAllowedFileType({
      fileName: "a.xls",
      mimeType: "application/vnd.ms-excel",
    });

    expect(pdf && matchesDeclaredFileType(pdf, SIGNATURES.pdf)).toBe(true);
    expect(pdf && matchesDeclaredFileType(pdf, SIGNATURES.png)).toBe(false);
    expect(png && matchesDeclaredFileType(png, SIGNATURES.png)).toBe(true);
    expect(png && matchesDeclaredFileType(png, SIGNATURES.jpeg)).toBe(false);
    expect(
      txt && matchesDeclaredFileType(txt, textEncoder.encode("ok\n")),
    ).toBe(true);
    expect(txt && matchesDeclaredFileType(txt, new Uint8Array([0x00]))).toBe(
      false,
    );
    expect(docx && matchesDeclaredFileType(docx, SIGNATURES.zip)).toBe(true);
    expect(docx && matchesDeclaredFileType(docx, SIGNATURES.ole)).toBe(false);
    expect(xls && matchesDeclaredFileType(xls, SIGNATURES.ole)).toBe(true);
    expect(pdf && matchesDeclaredFileType(pdf, new Uint8Array([]))).toBe(false);
  });

  it("reconhece texto simples com UTF-8, quebras de linha e abas", () => {
    expect(
      looksLikePlainText(textEncoder.encode("Olá, ação\nlinha 2\tfim")),
    ).toBe(true);
    expect(looksLikePlainText(new Uint8Array([]))).toBe(false);
    expect(looksLikePlainText(new Uint8Array([0x41, 0x00, 0x42]))).toBe(false);
    expect(looksLikePlainText(new Uint8Array([0x41, 0x01]))).toBe(false);
    expect(looksLikePlainText(new Uint8Array([0x41, 0x7f]))).toBe(false);
  });
});

describe("lib/storage/file-policy — Content-Disposition", () => {
  it("força attachment com fallback ASCII e filename* UTF-8", () => {
    const header = buildContentDisposition('Relatório "final"\r\n.pdf');

    expect(header.startsWith("attachment; filename=")).toBe(true);
    expect(header).toContain(
      "filename*=UTF-8''Relat%C3%B3rio%20%22final%22.pdf",
    );
    expect(header).toContain('filename="Relatorio _final_.pdf"');
    expect(header).not.toContain("\r");
    expect(header).not.toContain("\n");
    expect(header).not.toContain("inline");
  });

  it("usa fallback seguro para nome vazio", () => {
    const header = buildContentDisposition("");
    expect(header).toContain('filename="arquivo"');
    expect(header).toContain("filename*=UTF-8''arquivo");
  });
});
