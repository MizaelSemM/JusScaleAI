import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/server/errors";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findFirst: vi.fn(),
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
    },
  },
}));

vi.mock("next/headers", () => ({
  headers: mocks.headers,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

import { requireAuth, requireRole } from "@/lib/session";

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

function mockMembership(role: "OWNER" | "ADMIN" | "MEMBER") {
  mocks.findFirst.mockResolvedValue({
    role,
    organization: { id: "org-1", name: "Silva Advocacia" },
  });
}

describe("lib/session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.headers.mockResolvedValue(new Headers());
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("valida a sessão no servidor e obtém organização e papel do banco", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMembership("OWNER");

    const context = await requireAuth();

    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        organization: { select: { id: true, name: true } },
      },
    });
    expect(context).toEqual({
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
      role: "OWNER",
    });
  });

  it("redireciona para o login quando não há sessão válida", async () => {
    mocks.getSession.mockResolvedValue(null);

    await expect(requireAuth()).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/login");
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("redireciona para o login quando o usuário não possui vínculo", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mocks.findFirst.mockResolvedValue(null);

    await expect(requireAuth()).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });

  it("permite quando o papel está entre os autorizados", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMembership("ADMIN");

    const context = await requireRole("OWNER", "ADMIN");

    expect(context.role).toBe("ADMIN");
  });

  it("bloqueia quando o papel não está autorizado", async () => {
    mocks.getSession.mockResolvedValue(authSession);
    mockMembership("MEMBER");

    await expect(requireRole("OWNER", "ADMIN")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});
