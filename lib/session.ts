import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import type { Role } from "./generated/prisma/enums";
import { prismaBase } from "./prisma";
import {
  ForbiddenError,
  MissingOrganizationSelectionError,
} from "@/server/errors";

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
  } | null;
  role: Role | null;
  organizations: Array<{
    id: string;
    name: string;
    role: Role;
  }>;
};

export type ActiveOrganizationMembership = {
  role: Role;
  organization: {
    id: string;
    name: string;
  };
};

async function getAuthContext(): Promise<AuthContext | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return null;
  }

  const memberships = await prismaBase.membership.findMany({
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

  if (memberships.length === 0) {
    return null;
  }

  const organizations = memberships.map((membership) => ({
    id: membership.organization.id,
    name: membership.organization.name,
    role: membership.role,
  }));

  // Seleção automática apenas quando o usuário possui UMA organização.
  const single = memberships.length === 1 ? memberships[0] : null;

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
    organization: single
      ? { id: single.organization.id, name: single.organization.name }
      : null,
    role: single ? single.role : null,
    organizations,
  };
}

export async function requireAuth(): Promise<AuthContext> {
  const context = await getAuthContext();

  if (!context) {
    redirect("/login");
  }

  return context;
}

/**
 * Confere o papel do usuário na organização resolvida automaticamente
 * (usuários com uma única organização). Em cenários multi-organização,
 * resolva a organização ativa com `resolveActiveOrganization()` ou
 * `withAdmin()`/`withSession()` antes de verificar o papel.
 */
export async function requireRole(...roles: Role[]): Promise<AuthContext> {
  const context = await requireAuth();

  if (!context.role || !roles.includes(context.role)) {
    throw new ForbiddenError();
  }

  return context;
}

/**
 * Resolve a organização ativa do usuário.
 *
 * Regras:
 * - Uma organização: seleção automática.
 * - Múltiplas organizações: exige `organizationId` explicitamente selecionado
 *   (nunca fallback automático para a última Membership).
 * - O `organizationId` enviado pelo navegador é apenas uma dica de rota:
 *   é validado no servidor contra Membership do usuário autenticado.
 *   Nunca confiar somente no valor enviado.
 */
export async function resolveActiveOrganization(
  context: AuthContext,
  organizationId?: string | null,
): Promise<ActiveOrganizationMembership> {
  if (context.organizations.length === 1) {
    const [only] = context.organizations;

    if (organizationId && organizationId !== only.id) {
      throw new ForbiddenError("Você não tem acesso a esta organização.");
    }

    return {
      role: only.role,
      organization: { id: only.id, name: only.name },
    };
  }

  if (context.organizations.length === 0) {
    throw new ForbiddenError();
  }

  if (!organizationId) {
    throw new MissingOrganizationSelectionError();
  }

  const membership = await prismaBase.membership.findFirst({
    where: {
      userId: context.user.id,
      organizationId,
    },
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
    throw new ForbiddenError("Você não tem acesso a esta organização.");
  }

  return membership;
}
