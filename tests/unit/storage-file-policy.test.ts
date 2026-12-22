import { describe, expect, it } from "vitest";
import {
  buildContentDisposition,
  detectFileSignature,
  getFileExtension,
  getMimeTypeForFileName,
  inspectOfficeFile,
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
      ["docx", "jpeg", "jpg", "pdf", "png", "txt", "webp", "xlsx"].sort(),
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
    expect(getMimeTypeForFileName("a.docx")).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(getMimeTypeForFileName("a.xlsx")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(getMimeTypeForFileName("a.doc")).toBeNull();
    expect(getMimeTypeForFileName("a.xls")).toBeNull();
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
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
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
        fileName: "documento.doc",
        mimeType: "application/msword",
      }),
    ).toBeNull();
    expect(
      resolveAllowedFileType({
        fileName: "planilha.xls",
        mimeType: "application/vnd.ms-excel",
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
    const xlsx = resolveAllowedFileType({
      fileName: "a.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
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
    expect(xlsx && matchesDeclaredFileType(xlsx, SIGNATURES.zip)).toBe(true);
    expect(xlsx && matchesDeclaredFileType(xlsx, SIGNATURES.ole)).toBe(false);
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

type ZipEntrySpec = {
  name: string;
  data?: Uint8Array;
  compressedSize?: number;
  uncompressedSize?: number;
  flags?: number;
  method?: number;
};

function makeZip(
  entries: ZipEntrySpec[],
  options: {
    totalEntriesOverride?: number;
    centralDirSizeOverride?: number;
  } = {},
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  const u16 = (value: number) => [value & 0xff, (value >>> 8) & 0xff];
  const u32 = (value: number) => [
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data ?? new Uint8Array();
    const compressedSize = entry.compressedSize ?? data.byteLength;
    const uncompressedSize = entry.uncompressedSize ?? data.byteLength;
    const flags = entry.flags ?? 0;
    const method = entry.method ?? 0;

    const localHeader = new Uint8Array([
      ...u32(0x04034b50),
      ...u16(20),
      ...u16(flags),
      ...u16(method),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(compressedSize),
      ...u32(uncompressedSize),
      ...u16(nameBytes.byteLength),
      ...u16(0),
      ...nameBytes,
    ]);
    chunks.push(localHeader, data);

    central.push(
      new Uint8Array([
        ...u32(0x02014b50),
        ...u16(20),
        ...u16(20),
        ...u16(flags),
        ...u16(method),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(compressedSize),
        ...u32(uncompressedSize),
        ...u16(nameBytes.byteLength),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(offset),
        ...nameBytes,
      ]),
    );
    offset += localHeader.byteLength + data.byteLength;
  }

  const centralOffset = offset;
  const centralSize =
    options.centralDirSizeOverride ??
    central.reduce((total, part) => total + part.byteLength, 0);
  const totalEntries = options.totalEntriesOverride ?? entries.length;

  const eocd = new Uint8Array([
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(totalEntries),
    ...u16(totalEntries),
    ...u32(centralSize),
    ...u32(centralOffset),
    ...u16(0),
  ]);

  const result = new Uint8Array(
    chunks.reduce((total, part) => total + part.byteLength, 0) +
      central.reduce((total, part) => total + part.byteLength, 0) +
      eocd.byteLength,
  );
  let cursor = 0;
  for (const part of [...chunks, ...central, eocd]) {
    result.set(part, cursor);
    cursor += part.byteLength;
  }

  return result;
}

const CONTENT_TYPES = textEncoder.encode(
  '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
);

function validDocxZip(extraEntries: ZipEntrySpec[] = []): Uint8Array {
  return makeZip([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "word/document.xml", data: textEncoder.encode("<w:document/>") },
    ...extraEntries,
  ]);
}

function validXlsxZip(extraEntries: ZipEntrySpec[] = []): Uint8Array {
  return makeZip([
    { name: "[Content_Types].xml", data: CONTENT_TYPES },
    { name: "xl/workbook.xml", data: textEncoder.encode("<workbook/>") },
    ...extraEntries,
  ]);
}

function allowed(extension: "docx" | "xlsx") {
  const resolved = resolveAllowedFileType({
    fileName: `arquivo.${extension}`,
    mimeType:
      extension === "docx"
        ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  if (!resolved) {
    throw new Error("tipo deveria ser permitido");
  }
  return resolved;
}

describe("lib/storage/file-policy — inspeção OOXML/ZIP", () => {
  it("aceita docx e xlsx mínimos com estrutura esperada", () => {
    const docx = allowed("docx");
    const xlsx = allowed("xlsx");

    expect(inspectOfficeFile(docx, validDocxZip())).toBe(true);
    expect(inspectOfficeFile(xlsx, validXlsxZip())).toBe(true);
    expect(
      inspectOfficeFile(
        docx,
        validDocxZip([
          { name: "word/styles.xml", data: textEncoder.encode("<styles/>") },
        ]),
      ),
    ).toBe(true);
  });

  it("rejeita estrutura inválida, conteúdo não-zip e extensão trocada", () => {
    const docx = allowed("docx");
    expect(inspectOfficeFile(docx, new Uint8Array([]))).toBe(false);
    expect(inspectOfficeFile(docx, textEncoder.encode("não é zip"))).toBe(
      false,
    );
    expect(inspectOfficeFile(docx, SIGNATURES.zip)).toBe(false);
    expect(inspectOfficeFile(docx, validXlsxZip())).toBe(false);
    expect(inspectOfficeFile(docx, validDocxZip().slice(0, 30))).toBe(false);
    expect(
      inspectOfficeFile(docx, makeZip([{ name: "word/document.xml" }])),
    ).toBe(false);
  });

  it("rejeita macros VBA, ActiveX, embeddings, executáveis e path traversal", () => {
    const docx = allowed("docx");
    const maliciousEntries: ZipEntrySpec[] = [
      { name: "word/vbaProject.bin" },
      { name: "word/activeX/activeX1.xml" },
      { name: "word/embeddings/oleObject1.bin" },
      { name: "word/macro.exe" },
      { name: "../evil.xml" },
      { name: "/etc/passwd" },
      { name: "word/..\\evil.xml" },
    ];

    for (const entry of maliciousEntries) {
      expect(inspectOfficeFile(docx, validDocxZip([entry])), entry.name).toBe(
        false,
      );
    }

    expect(
      inspectOfficeFile(
        allowed("xlsx"),
        validXlsxZip([{ name: "xl/vbaProject.bin" }]),
      ),
    ).toBe(false);
  });

  it("rejeita ZIP criptografado, zip64, excesso de entradas e entradas gigantes", () => {
    const docx = allowed("docx");
    expect(
      inspectOfficeFile(
        docx,
        validDocxZip([{ name: "word/styles.xml", flags: 0x1 }]),
      ),
    ).toBe(false);
    expect(
      inspectOfficeFile(
        docx,
        makeZip(
          [
            { name: "[Content_Types].xml", data: CONTENT_TYPES },
            { name: "word/document.xml" },
          ],
          { totalEntriesOverride: 0xffff },
        ),
      ),
    ).toBe(false);
    expect(
      inspectOfficeFile(
        docx,
        makeZip(
          [
            { name: "[Content_Types].xml", data: CONTENT_TYPES },
            { name: "word/document.xml" },
          ],
          { totalEntriesOverride: 10_001 },
        ),
      ),
    ).toBe(false);
    expect(
      inspectOfficeFile(
        docx,
        validDocxZip([
          {
            name: "word/extra.bin",
            data: new Uint8Array(10),
            compressedSize: 10,
            uncompressedSize: 60 * 1024 * 1024,
          },
        ]),
      ),
    ).toBe(false);
    expect(
      inspectOfficeFile(
        docx,
        makeZip(
          [
            { name: "[Content_Types].xml", data: CONTENT_TYPES },
            { name: "word/document.xml" },
          ],
          { centralDirSizeOverride: 0xffffffff },
        ),
      ),
    ).toBe(false);
  });

  it("rejeita zip bomb simples por razão de compressão suspeita", () => {
    const docx = allowed("docx");
    const bomb = validDocxZip([
      {
        name: "word/bomb.bin",
        data: new Uint8Array(100),
        compressedSize: 100,
        uncompressedSize: 2 * 1024 * 1024,
      },
    ]);

    expect(inspectOfficeFile(docx, bomb)).toBe(false);
  });

  it("rejeita entrada com nome inválido/UTF-8 quebrado", () => {
    const docx = allowed("docx");
    const badNameZip = validDocxZip([{ name: "word/\u0000evil.xml" }]);
    expect(inspectOfficeFile(docx, badNameZip)).toBe(false);
  });
});
