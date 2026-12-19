import { Resend } from "resend";
import { env } from "./env";

type PasswordResetEmailInput = {
  to: string;
  name: string;
  url: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendPasswordResetEmail({
  to,
  name,
  url,
}: PasswordResetEmailInput): Promise<void> {
  if (!env.RESEND_API_KEY) {
    if (env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY é obrigatória para enviar e-mails.");
    }

    console.info(`[email:dev] Link de redefinição de senha para ${to}: ${url}`);
    return;
  }

  const resend = new Resend(env.RESEND_API_KEY);
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(url);

  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    subject: "Redefinição de senha — JusScale AI",
    text: `Olá, ${name}.\n\nRecebemos uma solicitação para redefinir sua senha no JusScale AI. Acesse o link abaixo para criar uma nova senha:\n\n${url}\n\nSe você não solicitou esta alteração, ignore este e-mail. O link expira em 1 hora.`,
    html: `
      <p>Olá, ${safeName}.</p>
      <p>Recebemos uma solicitação para redefinir sua senha no <strong>JusScale AI</strong>.</p>
      <p><a href="${safeUrl}">Redefinir minha senha</a></p>
      <p>Se você não solicitou esta alteração, ignore este e-mail. O link expira em 1 hora.</p>
    `,
  });

  if (error) {
    throw new Error(`Falha ao enviar e-mail de redefinição: ${error.message}`);
  }
}
