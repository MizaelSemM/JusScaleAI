import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const KEY_BYTES = 32;

/**
 * Chave de idempotência gerada no servidor ao renderizar o formulário público.
 * O cliente devolve a mesma chave ao enviar; o banco guarda apenas o hash.
 */
export function generateSubmissionKey(): string {
  return randomBytes(KEY_BYTES).toString("base64url");
}

export function hashSubmissionKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function verifySubmissionKey(
  key: string | null | undefined,
  storedHash: string | null | undefined,
): boolean {
  if (!key || typeof key !== "string" || !storedHash) {
    return false;
  }

  const computed = Buffer.from(hashSubmissionKey(key), "hex");
  const stored = Buffer.from(storedHash, "hex");

  if (computed.length !== stored.length) {
    return false;
  }

  return timingSafeEqual(computed, stored);
}
