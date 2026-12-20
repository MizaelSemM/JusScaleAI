import {
  requireAuth,
  resolveActiveOrganization,
  type ActiveOrganizationMembership,
  type AuthContext,
} from "@/lib/session";
import {
  ForbiddenError,
  MissingOrganizationSelectionError,
} from "@/server/errors";

export type PageOrganizationResult =
  | {
      status: "active";
      context: AuthContext;
      membership: ActiveOrganizationMembership;
    }
  | {
      status: "selection-required";
      context: AuthContext;
      message?: string;
    };

export async function resolvePageOrganization(
  organizationId?: string,
): Promise<PageOrganizationResult> {
  const context = await requireAuth();

  try {
    const membership = await resolveActiveOrganization(context, organizationId);
    return { status: "active", context, membership };
  } catch (error) {
    if (error instanceof MissingOrganizationSelectionError) {
      return { status: "selection-required", context };
    }

    if (error instanceof ForbiddenError) {
      return {
        status: "selection-required",
        context,
        message: error.message,
      };
    }

    throw error;
  }
}

export function firstSearchParam(
  value: string | string[] | undefined,
): string | undefined {
  return typeof value === "string" ? value : value?.[0];
}
