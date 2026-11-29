import { SiteHeader } from "@/components/SiteHeader";
import { AuthForm } from "@/components/AuthForm";

/** /login and /signup: one page, two tabs; "Le Bon Guest Book" (components/GuestBook.tsx) above the form. */
export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  return (
    <main className="login-page">
      <SiteHeader tone="paper" />
      <section className="login container" aria-label={mode === "signup" ? "Create an account" : "Sign in"}>
        <AuthForm mode={mode} />
      </section>
    </main>
  );
}
