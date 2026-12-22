import { describe, expect, it } from "vitest";
import {
  getTenantContext,
  MissingTenantContextError,
  requireAuthenticatedTenantContext,
  requirePublicTenantContext,
  requireTenantContext,
  runWithPublicTenant,
  runWithTenant,
} from "@/lib/tenant-context";

describe("lib/tenant-context — contexto público e autenticado", () => {
  it("falha fora de qualquer contexto de tenant", () => {
    expect(getTenantContext()).toBeUndefined();
    expect(() => requireTenantContext()).toThrow(MissingTenantContextError);
    expect(() => requireAuthenticatedTenantContext()).toThrow(
      MissingTenantContextError,
    );
    expect(() => requirePublicTenantContext()).toThrow(
      MissingTenantContextError,
    );
  });

  it("isola o contexto público sem usuário ou papel", () => {
    const result = runWithPublicTenant("org-1", () => {
      expect(getTenantContext()).toEqual({
        organizationId: "org-1",
        userId: null,
        role: null,
        public: true,
      });
      expect(requireTenantContext().organizationId).toBe("org-1");
      expect(requirePublicTenantContext()).toMatchObject({
        organizationId: "org-1",
        public: true,
      });
      expect(() => requireAuthenticatedTenantContext()).toThrow(
        "contexto autenticado",
      );
      return "ok";
    });

    expect(result).toBe("ok");
    expect(getTenantContext()).toBeUndefined();
  });

  it("contexto autenticado nunca satisfaz exigência pública", () => {
    const context = {
      organizationId: "org-1",
      userId: "user-1",
      role: "MEMBER" as const,
    };

    runWithTenant(context, () => {
      expect(requireAuthenticatedTenantContext()).toEqual(context);
      expect(requireTenantContext()).toEqual(context);
      expect(() => requirePublicTenantContext()).toThrow(
        "contexto público de coleta",
      );
    });

    expect(getTenantContext()).toBeUndefined();
  });
});
