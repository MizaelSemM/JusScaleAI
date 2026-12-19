import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/schemas/auth";

describe("schemas de autenticação", () => {
  describe("signupSchema", () => {
    it("aceita dados válidos e normaliza nome, escritório e e-mail", () => {
      const result = signupSchema.parse({
        name: "  Maria Silva  ",
        organizationName: "  Silva Advocacia  ",
        email: "  Maria@Exemplo.COM  ",
        password: "senha-forte",
      });

      expect(result).toEqual({
        name: "Maria Silva",
        organizationName: "Silva Advocacia",
        email: "maria@exemplo.com",
        password: "senha-forte",
      });
    });

    it("rejeita e-mail inválido", () => {
      const result = signupSchema.safeParse({
        name: "Maria Silva",
        organizationName: "Silva Advocacia",
        email: "nao-e-email",
        password: "senha-forte",
      });

      expect(result.success).toBe(false);
    });

    it("rejeita senha com menos de 8 caracteres", () => {
      const result = signupSchema.safeParse({
        name: "Maria Silva",
        organizationName: "Silva Advocacia",
        email: "maria@exemplo.com",
        password: "curta",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(["password"]);
      }
    });

    it("rejeita nome ou escritório vazios", () => {
      const result = signupSchema.safeParse({
        name: " ",
        organizationName: " ",
        email: "maria@exemplo.com",
        password: "senha-forte",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path[0])).toEqual(
          expect.arrayContaining(["name", "organizationName"]),
        );
      }
    });
  });

  describe("loginSchema", () => {
    it("aceita credenciais válidas", () => {
      const result = loginSchema.parse({
        email: "Maria@Exemplo.com",
        password: "senha-forte",
      });

      expect(result.email).toBe("maria@exemplo.com");
      expect(result.password).toBe("senha-forte");
    });

    it("rejeita e-mail inválido e senha vazia", () => {
      const result = loginSchema.safeParse({
        email: "invalido",
        password: "",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path[0])).toEqual(
          expect.arrayContaining(["email", "password"]),
        );
      }
    });
  });

  describe("forgotPasswordSchema", () => {
    it("normaliza o e-mail", () => {
      const result = forgotPasswordSchema.parse({
        email: "  Maria@Exemplo.COM ",
      });

      expect(result.email).toBe("maria@exemplo.com");
    });

    it("rejeita e-mail inválido", () => {
      expect(
        forgotPasswordSchema.safeParse({ email: "sem-arroba" }).success,
      ).toBe(false);
    });
  });

  describe("resetPasswordSchema", () => {
    it("aceita senha e confirmação iguais", () => {
      const result = resetPasswordSchema.parse({
        token: "token-valido",
        password: "nova-senha-forte",
        confirmPassword: "nova-senha-forte",
      });

      expect(result.password).toBe("nova-senha-forte");
    });

    it("rejeita confirmação diferente", () => {
      const result = resetPasswordSchema.safeParse({
        token: "token-valido",
        password: "nova-senha-forte",
        confirmPassword: "outra-senha",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
      }
    });

    it("rejeita senha curta e token vazio", () => {
      const result = resetPasswordSchema.safeParse({
        token: " ",
        password: "curta",
        confirmPassword: "curta",
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path[0])).toEqual(
          expect.arrayContaining(["token", "password"]),
        );
      }
    });
  });
});
