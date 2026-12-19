import type { Metadata } from "next";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Criar conta — JusScale AI",
};

export default function SignupPage() {
  return <SignupForm />;
}
