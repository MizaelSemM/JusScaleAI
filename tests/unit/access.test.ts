import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/server/errors";

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  requireRole: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAuth: mocks.requireAuth,
  requireRole: mocks.requireRole,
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
  organization: { id: "org-1", name: "Silva Advocacia" },
  role: "OWNER" as const,
};

describe("lib/access e lib/tenant-context", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAuth.mockResolvedValue(authContext);
    mocks.requireRole.mockResolvedValue(authContext);
  });

  it("withSession abre o contexto de tenant a partir da sessão do servidor", async () => {
    expect(getTenantContext()).toBeUndefined();

    const result = await withSession(async (context) => {
      expect(context).toBe(authContext);
      await Promise.resolve();
      return requireTenantContext();
    });

    expect(result).toEqual({
      organizationId: "org-1",
      userId: "user-1",
      role: "OWNER",
    });
    expect(mocks.requireAuth).toHaveBeenCalledTimes(1);
    expect(getTenantContext()).toBeUndefined();
  });

  it("withAdmin exige OWNER ou ADMIN antes de abrir o contexto", async () => {
    const result = await withAdmin((context) => {
      expect(context).toBe(authContext);
      return requireTenantContext().organizationId;
    });

    expect(mocks.requireRole).toHaveBeenCalledWith("OWNER", "ADMIN");
    expect(result).toBe("org-1");
  });

  it("withAdmin não executa o callback quando o papel não é autorizado", async () => {
    mocks.requireRole.mockRejectedValue(new ForbiddenError());
    const handler = vi.fn();

    await expect(withAdmin(handler)).rejects.toBeInstanceOf(ForbiddenError);

    expect(handler).not.toHaveBeenCalled();
    expect(getTenantContext()).toBeUndefined();
  });

  it("requireTenantContext lança erro fora de contexto", () => {
    expect(() => requireTenantContext()).toThrow(MissingTenantContextError);
  });
});
