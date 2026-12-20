"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { selectOrganizationSchema } from "@/lib/schemas/organization";

export async function signOutAction() {
  await auth.api.signOut({
    headers: await headers(),
  });

  redirect("/login");
}

export async function selectOrganizationAction(formData: FormData) {
  const parsed = selectOrganizationSchema.safeParse({
    organizationId: formData.get("organizationId"),
  });

  if (!parsed.success) {
    redirect("/dashboard");
  }

  // A dica de rota é apenas conveniência; o servidor revalida a Membership
  // em resolveActiveOrganization() antes de qualquer operação de negócio.
  redirect(`/dashboard?org=${encodeURIComponent(parsed.data.organizationId)}`);
}
