"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { loginSchema } from "@/lib/schemas/auth";

export async function loginAction(input: unknown) {
  const parsed = loginSchema.safeParse(input);

  if (!parsed.success) {
    return { ok: false as const, error: "Verifique os dados informados." };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });

    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "E-mail ou senha inválidos." };
  }
}
