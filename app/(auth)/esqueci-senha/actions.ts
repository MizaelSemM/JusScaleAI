"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { forgotPasswordSchema } from "@/lib/schemas/auth";

export async function requestPasswordResetAction(input: unknown) {
  const parsed = forgotPasswordSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false as const, error: "Informe um e-mail válido." };
  }

  try {
    await auth.api.requestPasswordReset({
      body: {
        email: parsed.data.email,
        redirectTo: "/redefinir-senha",
      },
      headers: await headers(),
    });
  } catch (error) {
    console.error("Erro ao solicitar redefinição de senha:", error);
  }

  return { ok: true as const };
}
