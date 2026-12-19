"use server";

import { auth } from "@/lib/auth";
import { resetPasswordSchema } from "@/lib/schemas/auth";

export async function resetPasswordAction(input: unknown) {
  const parsed = resetPasswordSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false as const, error: "Verifique os dados informados." };
  }

  try {
    await auth.api.resetPassword({
      body: {
        newPassword: parsed.data.password,
        token: parsed.data.token,
      },
    });

    return { ok: true as const };
  } catch {
    return {
      ok: false as const,
      error:
        "Link inválido ou expirado. Solicite uma nova redefinição de senha.",
    };
  }
}
