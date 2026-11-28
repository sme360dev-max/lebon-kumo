import type { Metadata } from "next";
import { AuthPage } from "@/components/AuthPage";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to your Le Bon Passport (demo).",
  alternates: { canonical: "/login/" },
  robots: { index: false },
};

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
