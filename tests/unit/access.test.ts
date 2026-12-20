import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ForbiddenError,
  MissingOrganizationSelectionError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  resolveActiveOrganization: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAuth: mocks.requireAuth,
  resolveActiveOrganization: mocks.resolveActiveOrganization,
}));

import { withAdmin, withSession } from "@/lib/access";
import {
  getTenantContext,
  MissingTenantContextError,
  requireTenantContext,
} from "@/lib/tenant-context";

const authContext = {
  user: {
    id: "user-1",
    name: "Maria Silva",
    email: "maria@exemplo.com",
    image: null,
  },
  session: {
    id: "session-1",
    expiresAt: new Date("2030-01-01T00:00:00.000Z"),
  },
  organization: null,
  role: null,
  organizations: [
    { id: "org-1", name: "Silva Advocacia", role: "OWNER" as const },
    { id: "org-2", name: "Outro Escritório", role: "MEMBER" as const },
  ],
};

const ownerMembership = {
  role: "OWNER" as const,
  organization: { id: "org-1", name: "Silva Advocacia" },
};

const adminMembership = {
  role: "ADMIN" as const,
  organization: { id: "org-2", name: "Outro Escritório" },
};

const memberMembership = {
  role: "MEMBER" as const,
  organization: { id: "org-2", name: "Outro Escritório" },
};

describe("lib/access e lib/tenant-context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuth.mockResolvedValue(authContext);
    mocks.resolveActiveOrganization.mockResolvedValue(ownerMembership);
  });

  it("withSession abre o contexto de tenant a partir da organização resolvida no servidor", async () => {
    expect(getTenantContext()).toBeUndefined();

    const result = await withSession(async (context) => {
      expect(context.organization).toEqual(ownerMembership.organization);
      expect(context.role).toBe("OWNER");
      expect(context.organizations).toBe(authContext.organizations);
      await Promise.resolve();
      return requireTenantContext();
    });

    expect(result).toEqual({
      organizationId: "org-1",
      userId: "user-1",
      role: "OWNER",
    });
    expect(mocks.requireAuth).toHaveBeenCalledTimes(1);
    expect(mocks.resolveActiveOrganization).toHaveBeenCalledWith(
      authContext,
      undefined,
    );
    expect(getTenantContext()).toBeUndefined();
  });

  it("withSession encaminha a organização explícita selecionada", async () => {
    mocks.resolveActiveOrganization.mockResolvedValue(adminMembership);

    const result = await withSession(
      (context) => {
        expect(context.organization).toEqual(adminMembership.organization);
        expect(context.role).toBe("ADMIN");
        return requireTenantContext();
      },
      { organizationId: "org-2" },
    );

    expect(mocks.resolveActiveOrganization).toHaveBeenCalledWith(
      authContext,
      "org-2",
    );
    expect(result).toEqual({
      organizationId: "org-2",
      userId: "user-1",
      role: "ADMIN",
    });
  });

  it("withSession não abre contexto nem chama handler quando falta seleção de organização", async () => {
    mocks.resolveActiveOrganization.mockRejectedValue(
      new MissingOrganizationSelectionError(),
    );
    const handler = vi.fn();

    await expect(withSession(handler)).rejects.toBeInstanceOf(
      MissingOrganizationSelectionError,
    );

    expect(handler).not.toHaveBeenCalled();
    expect(getTenantContext()).toBeUndefined();
  });

  it("withAdmin resolve a organização antes de validar papel e aceita ADMIN dela", async () => {
    mocks.resolveActiveOrganization.mockResolvedValue(adminMembership);

    const result = await withAdmin(
      (context) => {
        expect(context.organization).toEqual(adminMembership.organization);
        expect(context.role).toBe("ADMIN");
        return requireTenantContext().organizationId;
      },
      { organizationId: "org-2" },
    );

    expect(mocks.resolveActiveOrganization).toHaveBeenCalledWith(
      authContext,
      "org-2",
    );
    expect(result).toBe("org-2");
  });

  it("withAdmin não executa o callback quando o papel na organização resolvida não é autorizado", async () => {
    mocks.resolveActiveOrganization.mockResolvedValue(memberMembership);
    const handler = vi.fn();

    await expect(withAdmin(handler)).rejects.toBeInstanceOf(ForbiddenError);

    expect(handler).not.toHaveBeenCalled();
    expect(getTenantContext()).toBeUndefined();
  });

  it("withAdmin bloqueia quando a organização selecionada é inválida", async () => {
    mocks.resolveActiveOrganization.mockRejectedValue(
      new ForbiddenError("Você não tem acesso a esta organização."),
    );
    const handler = vi.fn();

    await expect(
      withAdmin(handler, { organizationId: "org-3" }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    expect(handler).not.toHaveBeenCalled();
    expect(getTenantContext()).toBeUndefined();
  });

  it("requireTenantContext lança erro fora de contexto", () => {
    expect(() => requireTenantContext()).toThrow(MissingTenantContextError);
  });
});
