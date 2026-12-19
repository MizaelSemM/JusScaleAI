import { hashPassword } from "better-auth/crypto";
import { prismaBase } from "@/lib/prisma";
import type { SignupInput } from "@/lib/schemas/auth";
import { EmailAlreadyInUseError } from "@/server/errors";

export type SignupResult = {
  userId: string;
  organizationId: string;
  membershipId: string;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export async function signup(input: SignupInput): Promise<SignupResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const organizationName = input.organizationName.trim();
  const passwordHash = await hashPassword(input.password);

  try {
    return await prismaBase.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (existing) {
        throw new EmailAlreadyInUseError();
      }

      const user = await tx.user.create({
        data: {
          name,
          email,
        },
        select: { id: true },
      });

      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
        },
      });

      const organization = await tx.organization.create({
        data: { name: organizationName },
        select: { id: true },
      });

      const membership = await tx.membership.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          role: "OWNER",
        },
        select: { id: true },
      });

      return {
        userId: user.id,
        organizationId: organization.id,
        membershipId: membership.id,
      };
    });
  } catch (error) {
    if (error instanceof EmailAlreadyInUseError) {
      throw error;
    }

    if (isUniqueConstraintError(error)) {
      throw new EmailAlreadyInUseError();
    }

    throw error;
  }
}
