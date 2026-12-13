import type { Metadata } from "next";
import Link from "next/link";
import { copy } from "@/lib/content";
import { live } from "@/lib/api";
import { SiteHeader } from "@/components/SiteHeader";
import { PassportBook } from "@/components/PassportBook";

export const metadata: Metadata = {
  title: "Le Bon Passport",
  description: "Collect a stamp with every purchase at Le Bon. Eight stamps earn a free coffee.",
  alternates: { canonical: "/passport/" },
};

const { passport } = copy;

const faq = [
  ...passport.faq,
  live
    ? { question: "Where are my stamps kept?", answer: "On your Le Bon account: sign in on any device to see them. Every pickup order you place here adds one." }
    : { question: "Is the Passport live?", answer: "Not yet. This is a working demo: stamps are saved in this browser only, and the programme is a proposal with terms to be confirmed with Le Bon." },
];

export default function PassportPage() {
  return (
    <main>
      <SiteHeader tone="paper" />
      <header className="pp-head container">
        <p className="pg-eyebrow">{passport.kicker}</p>
        <h1 className="pg-h1">
          {passport.title} <span className="pg-accent">{passport.accent}</span>
        </h1>
      </header>

      <section className="pp-book container" aria-label="Your passport">
        <PassportBook />
      </section>

      <section className="pp-more container" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="pg-h2">
          {passport.howTitle}
        </h2>
        <ol className="pp-steps">
          {passport.steps.map(({ title, line }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{line}</p>
            </li>
          ))}
        </ol>

        <div className="pp-faq">
          <h2 className="pg-h2">{passport.faqTitle}</h2>
          {faq.map(({ question, answer }) => (
            <details key={question} data-testid="faq-item">
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>

        <p className="pg-quiet pp-terms">
          {passport.terms} Placing {live ? "a pickup order" : "a demo order"} from the{" "}
          <Link href="/menu/" className="underline underline-offset-4">
            menu
          </Link>{" "}
          adds a stamp too.
        </p>
      </section>
    </main>
  );
}
