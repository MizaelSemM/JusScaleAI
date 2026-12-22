import { describe, expect, it } from "vitest";
import {
  generateSubmissionKey,
  hashSubmissionKey,
  verifySubmissionKey,
} from "@/lib/submission-key";

describe("lib/submission-key", () => {
  it("gera chaves aleatórias em base64url com 32 bytes", () => {
    const keys = new Set<string>();

    for (let index = 0; index < 50; index += 1) {
      const key = generateSubmissionKey();
      expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
      keys.add(key);
    }

    expect(keys.size).toBe(50);
  });

  it("armazena apenas hash SHA-256 determinístico", () => {
    const key = generateSubmissionKey();
    const hash = hashSubmissionKey(key);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(hashSubmissionKey(key));
    expect(hash).not.toContain(key);
    expect(hashSubmissionKey("outra-chave")).not.toBe(hash);
  });

  it("verifica a chave em tempo constante e rejeita entradas inválidas", () => {
    const key = generateSubmissionKey();
    const hash = hashSubmissionKey(key);

    expect(verifySubmissionKey(key, hash)).toBe(true);
    expect(verifySubmissionKey(`${key}x`, hash)).toBe(false);
    expect(verifySubmissionKey(generateSubmissionKey(), hash)).toBe(false);
    expect(verifySubmissionKey(key, hashSubmissionKey("outra"))).toBe(false);
    expect(verifySubmissionKey("", hash)).toBe(false);
    expect(verifySubmissionKey(null, hash)).toBe(false);
    expect(verifySubmissionKey(undefined, hash)).toBe(false);
    expect(verifySubmissionKey(key, null)).toBe(false);
    expect(verifySubmissionKey(key, "")).toBe(false);
    expect(verifySubmissionKey(key, "curto")).toBe(false);
    expect(verifySubmissionKey(key, "zz".repeat(32))).toBe(false);
  });
});
