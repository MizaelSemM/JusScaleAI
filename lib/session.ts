import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import type { Role } from "./generated/prisma/enums";
import { prismaBase } from "./prisma";
import { ForbiddenError } from "@/server/errors";

export type AuthContext = {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  };
  session: {
    id: string;
    expiresAt: Date;
  };
  organization: {
    id: string;
    name: string;
  };
  role: Role;
};

async function getAuthContext(): Promise<AuthContext | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return null;
  }

  const membership = await prismaBase.membership.findFirst({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      organization: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!membership) {
    return null;
  }

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    },
    session: {
      id: session.session.id,
      expiresAt: session.session.expiresAt,
    },
    organization: {
      id: membership.organization.id,
      name: membership.organization.name,
    },
    role: membership.role,
  };
}

export async function requireAuth(): Promise<AuthContext> {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  return context;
}

export async function requireRole(...roles: Role[]): Promise<AuthContext> {
  const context = await requireAuth();

  if (!roles.includes(context.role)) {
    throw new ForbiddenError();
  }

  return context;
}
