"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { signupSchema } from "@/lib/schemas/auth";
import { EmailAlreadyInUseError } from "@/server/errors";
import { signup } from "@/server/services/signup";

export async function signupAction(input: unknown) {
  const parsed = signupSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false as const, error: "Verifique os dados informados." };
  }

  const data = parsed.data;

  try {
    await signup(data);
  } catch (error) {
    if (error instanceof EmailAlreadyInUseError) {
      return { ok: false as const, error: error.message };
    }

    console.error("Erro ao cadastrar usuário:", error);
    return {
      ok: false as const,
      error: "Não foi possível criar sua conta. Tente novamente.",
    };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email: data.email,
        password: data.password,
      },
      headers: await headers(),
    });

    return { ok: true as const };
  } catch (error) {
    console.error("Erro ao entrar após cadastro:", error);
    return {
      ok: false as const,
      error: "Conta criada, mas não foi possível entrar. Faça login.",
    };
  }
}
