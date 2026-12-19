import { beforeEach, describe, expect, it, vi } from "vitest";
import { EmailAlreadyInUseError } from "@/server/errors";

const mocks = vi.hoisted(() => ({
  hashPassword: vi.fn(),
  transaction: vi.fn(),
  findUnique: vi.fn(),
  createUser: vi.fn(),
  createAccount: vi.fn(),
  createOrganization: vi.fn(),
  createMembership: vi.fn(),
}));

vi.mock("better-auth/crypto", () => ({
  hashPassword: mocks.hashPassword,
}));

vi.mock("@/lib/prisma", () => ({
  prismaBase: {
    $transaction: mocks.transaction,
  },
}));

import { signup } from "@/server/services/signup";

const tx = {
  user: {
    findUnique: mocks.findUnique,
    create: mocks.createUser,
  },
  account: {
    create: mocks.createAccount,
  },
  organization: {
    create: mocks.createOrganization,
  },
  membership: {
    create: mocks.createMembership,
  },
};

const validInput = {
  name: "  Maria Silva  ",
  organizationName: "  Silva Advocacia  ",
  email: "  Maria@Exemplo.COM  ",
  password: "senha-forte",
};

describe("server/services/signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.hashPassword.mockResolvedValue("hash-da-senha");
    mocks.findUnique.mockResolvedValue(null);
    mocks.createUser.mockResolvedValue({ id: "user-1" });
    mocks.createAccount.mockResolvedValue({ id: "account-1" });
    mocks.createOrganization.mockResolvedValue({ id: "org-1" });
    mocks.createMembership.mockResolvedValue({ id: "membership-1" });
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof tx) => unknown) => callback(tx),
    );
  });

  it("cria User, Account, Organization e Membership OWNER na mesma transação", async () => {
    const result = await signup(validInput);

    expect(mocks.hashPassword).toHaveBeenCalledWith("senha-forte");
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { email: "maria@exemplo.com" },
      select: { id: true },
    });
    expect(mocks.createUser).toHaveBeenCalledWith({
      data: { name: "Maria Silva", email: "maria@exemplo.com" },
      select: { id: true },
    });
    expect(mocks.createAccount).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        accountId: "user-1",
        providerId: "credential",
        password: "hash-da-senha",
      },
    });
    expect(mocks.createOrganization).toHaveBeenCalledWith({
      data: { name: "Silva Advocacia" },
      select: { id: true },
    });
    expect(mocks.createMembership).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        organizationId: "org-1",
        role: "OWNER",
      },
      select: { id: true },
    });
    expect(result).toEqual({
      userId: "user-1",
      organizationId: "org-1",
      membershipId: "membership-1",
    });
  });

  it("rejeita e-mail já cadastrado sem criar organização ou vínculo", async () => {
    mocks.findUnique.mockResolvedValue({ id: "user-existente" });

    await expect(signup(validInput)).rejects.toBeInstanceOf(
      EmailAlreadyInUseError,
    );

    expect(mocks.createUser).not.toHaveBeenCalled();
    expect(mocks.createAccount).not.toHaveBeenCalled();
    expect(mocks.createOrganization).not.toHaveBeenCalled();
    expect(mocks.createMembership).not.toHaveBeenCalled();
  });

  it("converte violação de unicidade do banco em EmailAlreadyInUseError", async () => {
    mocks.createUser.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );

    await expect(signup(validInput)).rejects.toBeInstanceOf(
      EmailAlreadyInUseError,
    );

    expect(mocks.createOrganization).not.toHaveBeenCalled();
    expect(mocks.createMembership).not.toHaveBeenCalled();
  });

  it("propaga erros inesperados", async () => {
    mocks.createOrganization.mockRejectedValue(new Error("banco indisponível"));

    await expect(signup(validInput)).rejects.toThrow("banco indisponível");
  });
});
