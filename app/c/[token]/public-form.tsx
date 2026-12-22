"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  FORM_FIELD_TYPE_LABELS,
  type FormFieldDefinition,
} from "@/lib/forms/field-types";
import {
  getFileExtension,
  getMimeTypeForFileName,
} from "@/lib/storage/file-policy";
import {
  ALLOWED_FILE_EXTENSIONS,
  UPLOAD_MAX_FILES_PER_FIELD,
  UPLOAD_MAX_FILE_SIZE_BYTES,
  UPLOAD_MAX_SUBMISSION_SIZE_BYTES,
} from "@/lib/storage/types";
import type { PublicFormView } from "@/server/services/public-links";
import {
  confirmUploadAction,
  startUploadAction,
  submitResponseAction,
} from "./actions";
import { LinkUnavailableCard } from "./unavailable";

type UploadStatus = "uploading" | "confirming" | "confirmed" | "error";

type ClientFile = {
  localId: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  status: UploadStatus;
  progress: number;
  fileId?: string;
  error?: string;
};

type FieldValue = string | boolean | string[];

const INPUT_CLASS =
  "min-h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30";

const ALLOWED_EXTENSIONS_TEXT = ALLOWED_FILE_EXTENSIONS.join(", ");
const ACCEPT_ATTR = ALLOWED_FILE_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function putWithProgress(input: {
  url: string;
  headers: Record<string, string>;
  file: File;
  onProgress: (percent: number) => void;
  register: (xhr: XMLHttpRequest) => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const xhr = new XMLHttpRequest();
      input.register(xhr);
      xhr.open("PUT", input.url, true);
      xhr.timeout = 300_000;

      for (const [key, value] of Object.entries(input.headers)) {
        xhr.setRequestHeader(key, value);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          input.onProgress(
            Math.min(100, Math.round((event.loaded / event.total) * 100)),
          );
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error("upload failed"));
        }
      };
      xhr.onerror = () => reject(new Error("upload failed"));
      xhr.onabort = () => reject(new Error("upload aborted"));
      xhr.ontimeout = () => reject(new Error("upload timeout"));
      xhr.send(input.file);
    } catch {
      reject(new Error("upload failed"));
    }
  });
}

function describeFileStatus(file: ClientFile): string {
  if (file.status === "uploading") {
    return `Enviando... ${file.progress}%`;
  }

  if (file.status === "confirming") {
    return "Verificando arquivo...";
  }

  if (file.status === "confirmed") {
    return "Enviado";
  }

  return file.error ?? "Falha no envio";
}

export function PublicForm({
  token,
  view,
}: {
  token: string;
  view: PublicFormView;
}) {
  const fields = [...view.definition.fields].sort(
    (first, second) => first.order - second.order,
  );
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [filesByField, setFilesByField] = useState<
    Record<string, ClientFile[]>
  >({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const xhrRefs = useRef<Record<string, XMLHttpRequest>>({});

  if (unavailable) {
    return <LinkUnavailableCard />;
  }

  if (submitted) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Respostas enviadas</CardTitle>
          <CardDescription>
            Recebemos suas respostas com sucesso. O escritório responsável dará
            continuidade pelo contato informado.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Este link não pode ser reutilizado. Caso precise enviar novas
            informações, solicite um novo link ao escritório.
          </p>
        </CardContent>
      </Card>
    );
  }

  function setFieldValue(fieldId: string, value: FieldValue | undefined) {
    setValues((current) => {
      const next = { ...current };

      if (value === undefined) {
        delete next[fieldId];
      } else {
        next[fieldId] = value;
      }

      return next;
    });
    setFieldErrors((current) => {
      if (!current[fieldId]) {
        return current;
      }
      const next = { ...current };
      delete next[fieldId];
      return next;
    });
  }

  function patchFile(
    fieldId: string,
    localId: string,
    patch: Partial<ClientFile>,
  ) {
    setFilesByField((current) => ({
      ...current,
      [fieldId]: (current[fieldId] ?? []).map((file) =>
        file.localId === localId ? { ...file, ...patch } : file,
      ),
    }));
  }

  async function uploadOne(fieldId: string, localId: string, file: File) {
    const mimeType = getMimeTypeForFileName(file.name) ?? file.type;
    let started: Awaited<ReturnType<typeof startUploadAction>>;

    try {
      started = await startUploadAction(token, {
        fieldId,
        originalName: file.name,
        mimeType,
        sizeBytes: file.size,
      });
    } catch {
      patchFile(fieldId, localId, {
        status: "error",
        error: "Falha no envio do arquivo. Tente novamente.",
      });
      return;
    }

    if (!started.ok) {
      if (started.reason === "unavailable") {
        setUnavailable(true);
        return;
      }

      patchFile(fieldId, localId, {
        status: "error",
        error: "Não foi possível enviar o arquivo. Verifique tipo e tamanho.",
      });
      return;
    }

    try {
      await putWithProgress({
        url: started.upload.url,
        headers: started.upload.headers,
        file,
        onProgress: (percent) =>
          patchFile(fieldId, localId, { progress: percent }),
        register: (xhr) => {
          xhrRefs.current[localId] = xhr;
        },
      });
    } catch {
      patchFile(fieldId, localId, {
        status: "error",
        error: "Falha no envio do arquivo. Tente novamente.",
      });
      return;
    } finally {
      delete xhrRefs.current[localId];
    }

    patchFile(fieldId, localId, { status: "confirming", progress: 100 });

    let confirmed: Awaited<ReturnType<typeof confirmUploadAction>>;

    try {
      confirmed = await confirmUploadAction(token, {
        fileId: started.fileId,
      });
    } catch {
      patchFile(fieldId, localId, {
        status: "error",
        error: "Não foi possível verificar o arquivo. Tente novamente.",
      });
      return;
    }

    if (!confirmed.ok) {
      if (confirmed.reason === "unavailable") {
        setUnavailable(true);
        return;
      }

      patchFile(fieldId, localId, {
        status: "error",
        error: "Arquivo rejeitado na verificação. Envie outro arquivo válido.",
      });
      return;
    }

    patchFile(fieldId, localId, {
      status: "confirmed",
      progress: 100,
      fileId: confirmed.file.fileId,
    });
  }

  function handleFiles(fieldId: string, incomingFiles: File[]) {
    if (incomingFiles.length === 0) {
      return;
    }

    const existing = filesByField[fieldId] ?? [];
    let remainingSlots = UPLOAD_MAX_FILES_PER_FIELD - existing.length;
    const accepted: Array<{ localId: string; file: File; mimeType: string }> =
      [];
    let validationError: string | null = null;

    for (const file of incomingFiles) {
      if (remainingSlots <= 0) {
        validationError = `Envie no máximo ${UPLOAD_MAX_FILES_PER_FIELD} arquivos por campo.`;
        break;
      }

      const extension = getFileExtension(file.name);

      if (!(ALLOWED_FILE_EXTENSIONS as readonly string[]).includes(extension)) {
        validationError = `Tipo de arquivo não permitido. Use: ${ALLOWED_EXTENSIONS_TEXT}.`;
        continue;
      }

      if (file.size <= 0) {
        validationError = "O arquivo está vazio.";
        continue;
      }

      if (file.size > UPLOAD_MAX_FILE_SIZE_BYTES) {
        validationError = `Cada arquivo pode ter no máximo ${formatFileSize(UPLOAD_MAX_FILE_SIZE_BYTES)}.`;
        continue;
      }

      const mimeType = getMimeTypeForFileName(file.name) ?? file.type;
      accepted.push({ localId: crypto.randomUUID(), file, mimeType });
      remainingSlots -= 1;
    }

    setFieldErrors((current) => {
      const next = { ...current };
      if (validationError) {
        next[fieldId] = validationError;
      } else {
        delete next[fieldId];
      }
      return next;
    });

    if (accepted.length === 0) {
      return;
    }

    setFilesByField((current) => ({
      ...current,
      [fieldId]: [
        ...(current[fieldId] ?? []),
        ...accepted.map(({ localId, file, mimeType }) => ({
          localId,
          name: file.name,
          sizeBytes: file.size,
          mimeType,
          status: "uploading" as const,
          progress: 0,
        })),
      ],
    }));

    for (const item of accepted) {
      void uploadOne(fieldId, item.localId, item.file);
    }
  }

  function removeFile(fieldId: string, localId: string) {
    xhrRefs.current[localId]?.abort();
    delete xhrRefs.current[localId];
    setFilesByField((current) => ({
      ...current,
      [fieldId]: (current[fieldId] ?? []).filter(
        (file) => file.localId !== localId,
      ),
    }));
  }

  function validateField(field: FormFieldDefinition): string | undefined {
    if (field.type === "ARQUIVO") {
      const files = filesByField[field.id] ?? [];

      if (files.some((file) => file.status === "error")) {
        return "Remova o arquivo com erro antes de enviar.";
      }

      if (
        files.some(
          (file) => file.status === "uploading" || file.status === "confirming",
        )
      ) {
        return "Aguarde o envio dos arquivos terminar.";
      }

      const confirmed = files.filter(
        (file) => file.status === "confirmed" && file.fileId,
      );

      if (field.required && confirmed.length === 0) {
        return "Envie ao menos um arquivo.";
      }

      return undefined;
    }

    const value = values[field.id];

    if (field.type === "SIM_NAO") {
      if (field.required && typeof value !== "boolean") {
        return "Selecione sim ou não.";
      }
      return undefined;
    }

    if (field.type === "SELECAO_MULTIPLA") {
      if (field.required && (!Array.isArray(value) || value.length === 0)) {
        return "Selecione ao menos uma opção.";
      }
      return undefined;
    }

    if (field.required && (typeof value !== "string" || value.trim() === "")) {
      return "Preencha este campo.";
    }

    return undefined;
  }

  function buildAnswers(): Record<string, unknown> | null {
    const errors: Record<string, string> = {};
    const answers: Record<string, unknown> = {};
    let totalFileBytes = 0;

    for (const field of fields) {
      const message = validateField(field);

      if (message) {
        errors[field.id] = message;
      }

      if (field.type === "ARQUIVO") {
        const confirmed = (filesByField[field.id] ?? []).filter(
          (file) => file.status === "confirmed" && file.fileId,
        );

        if (confirmed.length > 0) {
          answers[field.id] = confirmed.map((file) => file.fileId as string);
          totalFileBytes += confirmed.reduce(
            (total, file) => total + file.sizeBytes,
            0,
          );
        }
        continue;
      }

      const value = values[field.id];

      if (field.type === "SIM_NAO") {
        if (typeof value === "boolean") {
          answers[field.id] = value;
        }
        continue;
      }

      if (field.type === "SELECAO_MULTIPLA") {
        if (Array.isArray(value) && value.length > 0) {
          answers[field.id] = value;
        }
        continue;
      }

      if (typeof value === "string" && value.trim() !== "") {
        answers[field.id] = value;
      }
    }

    if (totalFileBytes > UPLOAD_MAX_SUBMISSION_SIZE_BYTES) {
      setFormError(
        `O total de arquivos excede ${formatFileSize(UPLOAD_MAX_SUBMISSION_SIZE_BYTES)}.`,
      );
      return null;
    }

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setFormError("Verifique os campos destacados.");
      return null;
    }

    return answers;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    setFormError(null);
    const answers = buildAnswers();

    if (!answers) {
      return;
    }

    setSubmitting(true);

    try {
      const result = await submitResponseAction(token, {
        submissionKey: view.submissionKey,
        answers,
      });

      if (result.ok) {
        setSubmitted(true);
        return;
      }

      if (result.reason === "unavailable") {
        setUnavailable(true);
        return;
      }

      setFormError(result.error);
    } catch {
      setFormError(
        "Não foi possível concluir o envio. Verifique os dados e tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{view.formName}</CardTitle>
        <CardDescription>
          {view.formDescription ?? "Preencha os campos abaixo."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4"
        >
          {formError ? (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {formError}
            </p>
          ) : null}

          {fields.map((field) => {
            const inputId = `field-${field.id}`;
            const errorId = `${inputId}-error`;
            const error = fieldErrors[field.id];
            const value = values[field.id];
            const files = filesByField[field.id] ?? [];
            const requiredMark = field.required ? (
              <span className="text-destructive" aria-hidden="true">
                {" "}
                *
              </span>
            ) : null;

            return (
              <div
                key={field.id}
                className="flex flex-col gap-2 rounded-lg border p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {field.type === "SELECAO_MULTIPLA" ? (
                    <span className="text-sm font-medium">
                      {field.label}
                      {requiredMark}
                    </span>
                  ) : (
                    <Label htmlFor={inputId} className="text-sm font-medium">
                      {field.label}
                      {requiredMark}
                    </Label>
                  )}
                  <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    {FORM_FIELD_TYPE_LABELS[field.type]}
                  </span>
                </div>

                {field.helpText ? (
                  <p className="text-xs text-muted-foreground">
                    {field.helpText}
                  </p>
                ) : null}

                {field.type === "TEXTO_CURTO" ? (
                  <input
                    id={inputId}
                    type="text"
                    maxLength={500}
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      setFieldValue(field.id, event.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                ) : null}

                {field.type === "TEXTO_LONGO" ? (
                  <textarea
                    id={inputId}
                    rows={4}
                    maxLength={5000}
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      setFieldValue(field.id, event.target.value)
                    }
                    className={`${INPUT_CLASS} min-h-20 py-2`}
                  />
                ) : null}

                {field.type === "NUMERO" ? (
                  <input
                    id={inputId}
                    type="number"
                    step="any"
                    inputMode="decimal"
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      setFieldValue(field.id, event.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                ) : null}

                {field.type === "DATA" ? (
                  <input
                    id={inputId}
                    type="date"
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      setFieldValue(field.id, event.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                ) : null}

                {field.type === "SELECAO_UNICA" ? (
                  <select
                    id={inputId}
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      setFieldValue(
                        field.id,
                        event.target.value === ""
                          ? undefined
                          : event.target.value,
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="">Selecione uma opção</option>
                    {(field.options ?? []).map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : null}

                {field.type === "SELECAO_MULTIPLA" ? (
                  <div
                    role="group"
                    aria-labelledby={`${inputId}-legend`}
                    aria-describedby={error ? errorId : undefined}
                    className="flex flex-col gap-1"
                  >
                    <span id={`${inputId}-legend`} className="sr-only">
                      {field.label}
                    </span>
                    {(field.options ?? []).map((option) => {
                      const selected =
                        Array.isArray(value) && value.includes(option.id);

                      return (
                        <label
                          key={option.id}
                          className="flex items-center gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(event) => {
                              const current = Array.isArray(value) ? value : [];
                              const next = event.target.checked
                                ? [...current, option.id]
                                : current.filter((item) => item !== option.id);
                              setFieldValue(
                                field.id,
                                next.length > 0 ? next : undefined,
                              );
                            }}
                          />
                          {option.label}
                        </label>
                      );
                    })}
                  </div>
                ) : null}

                {field.type === "SIM_NAO" ? (
                  <select
                    id={inputId}
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    value={
                      typeof value === "boolean" ? (value ? "sim" : "nao") : ""
                    }
                    onChange={(event) => {
                      const next = event.target.value;

                      if (next === "sim") {
                        setFieldValue(field.id, true);
                      } else if (next === "nao") {
                        setFieldValue(field.id, false);
                      } else {
                        setFieldValue(field.id, undefined);
                      }
                    }}
                    className={INPUT_CLASS}
                  >
                    <option value="">Selecione</option>
                    <option value="sim">Sim</option>
                    <option value="nao">Não</option>
                  </select>
                ) : null}

                {field.type === "CPF" ||
                field.type === "CNPJ" ||
                field.type === "EMAIL" ||
                field.type === "TELEFONE" ? (
                  <input
                    id={inputId}
                    type={field.type === "EMAIL" ? "email" : "text"}
                    inputMode={
                      field.type === "EMAIL"
                        ? "email"
                        : field.type === "TELEFONE"
                          ? "tel"
                          : "numeric"
                    }
                    maxLength={field.type === "EMAIL" ? 254 : 30}
                    required={field.required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    placeholder={
                      field.type === "CPF"
                        ? "000.000.000-00"
                        : field.type === "CNPJ"
                          ? "00.000.000/0000-00"
                          : field.type === "TELEFONE"
                            ? "(00) 00000-0000"
                            : undefined
                    }
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      setFieldValue(field.id, event.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                ) : null}

                {field.type === "ARQUIVO" ? (
                  <div className="flex flex-col gap-2">
                    <input
                      id={inputId}
                      type="file"
                      multiple
                      accept={ACCEPT_ATTR}
                      disabled={
                        submitting || files.length >= UPLOAD_MAX_FILES_PER_FIELD
                      }
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? errorId : undefined}
                      onChange={(event) => {
                        const input = event.currentTarget;
                        const selected = Array.from(input.files ?? []);
                        input.value = "";
                        handleFiles(field.id, selected);
                      }}
                      className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-input file:bg-background file:px-2.5 file:py-1 file:text-sm file:font-medium"
                    />
                    <p className="text-xs text-muted-foreground">
                      Até {UPLOAD_MAX_FILES_PER_FIELD} arquivos por campo,{" "}
                      {formatFileSize(UPLOAD_MAX_FILE_SIZE_BYTES)} por arquivo.
                      Tipos: {ALLOWED_EXTENSIONS_TEXT}.
                    </p>

                    {files.length > 0 ? (
                      <ul className="flex flex-col gap-2">
                        {files.map((file) => (
                          <li
                            key={file.localId}
                            className="flex flex-col gap-1 rounded-lg border p-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm">
                                {file.name}{" "}
                                <span className="text-xs text-muted-foreground">
                                  ({formatFileSize(file.sizeBytes)})
                                </span>
                              </span>
                              {file.status !== "confirming" ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="xs"
                                  disabled={submitting}
                                  onClick={() =>
                                    removeFile(field.id, file.localId)
                                  }
                                >
                                  Remover
                                </Button>
                              ) : null}
                            </div>
                            {file.status === "uploading" ? (
                              <div
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={file.progress}
                                aria-label={`Envio de ${file.name}`}
                                className="h-2 w-full overflow-hidden rounded bg-muted"
                              >
                                <div
                                  className="h-full rounded bg-primary transition-all"
                                  style={{ width: `${file.progress}%` }}
                                />
                              </div>
                            ) : null}
                            <span
                              className={
                                file.status === "error"
                                  ? "text-xs text-destructive"
                                  : "text-xs text-muted-foreground"
                              }
                            >
                              {describeFileStatus(file)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                {error ? (
                  <p id={errorId} className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            );
          })}

          <p className="text-xs text-muted-foreground">
            O total de arquivos enviados neste formulário pode chegar a{" "}
            {formatFileSize(UPLOAD_MAX_SUBMISSION_SIZE_BYTES)}. Seus dados serão
            usados pelo escritório responsável apenas para este atendimento.
          </p>

          <Button type="submit" disabled={submitting}>
            {submitting ? "Enviando respostas..." : "Enviar respostas"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
