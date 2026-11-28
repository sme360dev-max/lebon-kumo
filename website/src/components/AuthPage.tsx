import { SiteHeader } from "@/components/SiteHeader";
import { AuthForm } from "@/components/AuthForm";

/** /login and /signup: one page, two tabs, the Le Bon Passport (its cover and identity page) beside the form. */
export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  return (
    <main className="login-page">
      <SiteHeader tone="paper" />
      {/* the passport's entrance plays once per visit: decided before first paint, so nothing flashes */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(!sessionStorage.getItem("lebon.pass.entered")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){sessionStorage.setItem("lebon.pass.entered","1");document.documentElement.setAttribute("data-pass-enter","")}}catch(e){}`,
        }}
      />
      <section className="login container" aria-label={mode === "signup" ? "Create an account" : "Sign in"}>
        <AuthForm mode={mode} />
      </section>
    </main>
  );
}
