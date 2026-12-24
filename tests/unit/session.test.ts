import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ForbiddenError,
  MissingOrganizationSelectionError,
} from "@/server/errors";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  headers: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prismaBase: {
    membership: {
      findFirst: mocks.findFirst,
      findMany: mocks.findMany,
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: mocks.headers,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

import {
  requireAuth,
  requireRole,
  resolveActiveOrganization,
} from "@/lib/session";

const authSession = {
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
};

const silvaMembership = {
  role: "OWNER" as const,
  organization: { id: "org-1", name: "Silva Advocacia" },
};

const outroMembership = {
  role: "ADMIN" as const,
  organization: { id: "org-2", name: "Outro Escritório" },
};

const expectedUser = {
  id: "user-1",
  name: "Maria Silva",
  email: "maria@exemplo.com",
  image: null,
};

const expectedSession = {
  id: "session-1",
  expiresAt: new Date("2030-01-01T00:00:00.000Z"),
};

function mockMemberships(memberships: unknown[]) {
  mocks.findMany.mockResolvedValue(memberships);
}

describe("lib/session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.headers.mockResolvedValue(new Headers());
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("valida a sessão no servidor e resolve automaticamente uma única organização", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership]);

    const context = await requireAuth();

    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        organization: { select: { id: true, name: true } },
      },
    });
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(context).toEqual({
      user: expectedUser,
      session: expectedSession,
      organization: { id: "org-1", name: "Silva Advocacia" },
      role: "OWNER",
      organizations: [{ id: "org-1", name: "Silva Advocacia", role: "OWNER" }],
    });
  });

  it("redireciona para o login quando não há sessão válida", async () => {
    mocks.getSession.mockResolvedValue(null);

    await expect(requireAuth()).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/login");
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("redireciona para o login quando o usuário não possui vínculo", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([]);

    await expect(requireAuth()).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });

  it("não seleciona automaticamente organização quando o usuário possui múltiplas", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership, outroMembership]);

    const context = await requireAuth();

    expect(context.organization).toBeNull();
    expect(context.role).toBeNull();
    expect(context.organizations).toEqual([
      { id: "org-1", name: "Silva Advocacia", role: "OWNER" },
      { id: "org-2", name: "Outro Escritório", role: "ADMIN" },
    ]);
  });

  it("permite quando o papel está entre os autorizados na única organização", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([{ ...silvaMembership, role: "ADMIN" }]);

    const context = await requireRole("OWNER", "ADMIN");

    expect(context.role).toBe("ADMIN");
  });

  it("bloqueia quando o papel não está autorizado", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([{ ...silvaMembership, role: "MEMBER" }]);

    await expect(requireRole("OWNER", "ADMIN")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it("bloqueia requireRole em contexto multi-organização sem organização resolvida", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership, outroMembership]);

    await expect(requireRole("OWNER", "ADMIN")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("resolve ativamente a organização em single-org sem consultar o banco", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership]);
    const context = await requireAuth();

    const resolved = await resolveActiveOrganization(context);

    expect(resolved).toEqual(silvaMembership);
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("rejeita organizationId explícito estrangeiro em single-org", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership]);
    const context = await requireAuth();

    await expect(
      resolveActiveOrganization(context, "org-2"),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("aceita organizationId explícito igual à única organização", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership]);
    const context = await requireAuth();

    await expect(resolveActiveOrganization(context, "org-1")).resolves.toEqual(
      silvaMembership,
    );
  });

  it("exige seleção explícita em multi-org e não usa fallback", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership, outroMembership]);
    const context = await requireAuth();

    await expect(resolveActiveOrganization(context)).rejects.toBeInstanceOf(
      MissingOrganizationSelectionError,
    );
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("valida no servidor a organização selecionada em multi-org pelo userId da sessão", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership, outroMembership]);
    const context = await requireAuth();
    mocks.findFirst.mockResolvedValue(outroMembership);

    const resolved = await resolveActiveOrganization(context, "org-2");

    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { userId: "user-1", organizationId: "org-2" },
      select: {
        role: true,
        organization: { select: { id: true, name: true } },
      },
    });
    expect(resolved).toEqual(outroMembership);
  });

  it("bloqueia organização estrangeira ou inválida em multi-org", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMemberships([silvaMembership, outroMembership]);
    const context = await requireAuth();
    mocks.findFirst.mockResolvedValue(null);

    await expect(
      resolveActiveOrganization(context, "org-de-outro-usuario"),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { userId: "user-1", organizationId: "org-de-outro-usuario" },
      select: {
        role: true,
        organization: { select: { id: true, name: true } },
      },
    });
  });
});
