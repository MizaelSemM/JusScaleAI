import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Entrar — JusScale AI",
};

export default function LoginPage() {
  return <LoginForm />;
}
