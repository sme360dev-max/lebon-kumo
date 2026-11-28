import type { Metadata } from "next";
import Link from "next/link";
import { passportRules } from "@/lib/content";
import { live } from "@/lib/api";
import { SiteHeader } from "@/components/SiteHeader";
import { PassportBook } from "@/components/PassportBook";

export const metadata: Metadata = {
  title: "Le Bon Passport",
  description: "Collect a stamp with every purchase at Le Bon. Eight stamps earn a free coffee.",
  alternates: { canonical: "/passport/" },
};

const steps = [
  ["Order anything", "One purchase = one stamp, whether it's a flat white or the Bon Breakfast."],
  [`Fill ${passportRules.stampsForReward} stamps`, "Four pages, two stamps a page. The pages turn as they fill."],
  [`Redeem your ${passportRules.reward}`, "Redeeming resets the passport to zero, ready for the next eight."],
] as const;

const faq = [
  ["How do I earn a stamp?", "One purchase = one stamp. Any order counts, from a coffee to the all day breakfast."],
  [`How many stamps for a ${passportRules.reward}?`, `${passportRules.stampsForReward} stamps = one ${passportRules.reward}.`],
  ["What happens when I redeem?", "Redeeming the coffee resets the passport to zero, and a fresh passport is ready straight away."],
  ["Can I collect more than eight stamps?", "A full passport stays full until it is redeemed: extra purchases don't spill over onto the next one."],
  live
    ? ["Where are my stamps kept?", "On your Le Bon account: sign in on any device to see them. Every pickup order you place here adds one."]
    : ["Is the Passport live?", "Not yet. This is a working demo: stamps are saved in this browser only, and the programme is a proposal with terms to be confirmed with Le Bon."],
] as const;

export default function PassportPage() {
  return (
    <main>
      <SiteHeader tone="paper" />
      <header className="pp-head container">
        <p className="pg-eyebrow">Le Bon Passport</p>
        <h1 className="pg-h1">
          One stamp for every order. <span className="pg-accent">Eight stamps, a {passportRules.reward}.</span>
        </h1>
      </header>

      <section className="pp-book container" aria-label="Your passport">
        <PassportBook />
      </section>

      <section className="pp-more container" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="pg-h2">
          How it works
        </h2>
        <ol className="pp-steps">
          {steps.map(([title, body]) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>

        <div className="pp-faq">
          <h2 className="pg-h2">Questions</h2>
          {faq.map(([question, answer]) => (
            <details key={question} data-testid="faq-item">
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>

        <p className="pg-quiet pp-terms">
          Proposed programme. Terms to be confirmed with Le Bon. Placing {live ? "a pickup order" : "a demo order"} from the{" "}
          <Link href="/menu/" className="underline underline-offset-4">
            menu
          </Link>{" "}
          adds a stamp too.
        </p>
      </section>
    </main>
  );
}
