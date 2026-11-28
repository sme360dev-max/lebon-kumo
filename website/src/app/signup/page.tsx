import type { Metadata } from "next";
import { AuthPage } from "@/components/AuthPage";

export const metadata: Metadata = {
  title: "Sign up",
  description: "Create a Le Bon Passport account (demo).",
  alternates: { canonical: "/signup/" },
  robots: { index: false },
};

export default function SignupPage() {
  return <AuthPage mode="signup" />;
}
