import type { Metadata } from "next";
import Link from "next/link";
import { business, copy, menu, menuItems } from "@/lib/content";
import { live } from "@/lib/api";
import { SiteHeader } from "@/components/SiteHeader";
import { MenuApp } from "@/components/MenuApp";
import { OpenStatusLine } from "@/components/OpenStatus";
import { UberEatsButton } from "@/components/UberEatsLogo";
import { IconArrowRight } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Menu",
  description:
    "Le Bon's full menu: all day breakfast, lunch, salads, bagels and brioches, coffee, loose leaf teas, signature sips and shakes.",
  alternates: { canonical: "/menu/" },
};

/** The house signatures named in business.json, looked up on the real menu. */
const signatures = business.signatures.flatMap((name) => menuItems.filter((item) => item.key === name && item.photo).slice(0, 1));

export default function MenuPage() {
  return (
    <main>
      <SiteHeader tone="paper" />
      <header className="mhead container">
        <div>
          <h1 className="mhead-title">{copy.menu.title}</h1>
          <p className="mhead-line">
            {copy.menu.lead} {business.barNote}
          </p>
          <OpenStatusLine />
        </div>
        <UberEatsButton testId="uber-link" />
      </header>

      <MenuApp sections={menu} signatures={signatures} />

      {/* functions & catering */}
      <aside className="container mhost" aria-label="Functions and catering">
        <Link href="/book/?type=function" className="mhost-link" data-testid="menu-functions">
          <span className="mhost-q">{copy.menu.hostQuestion}</span>
          <span className="mhost-a">
            {copy.menu.hostAnswer} <IconArrowRight size={16} />
          </span>
        </Link>
      </aside>

      {live ? (
        <p className="container mnote">
          {copy.menu.note.replaceAll("{phone}", business.phone)}
        </p>
      ) : (
        <p className="container mnote">
          Prices shown are Le Bon&rsquo;s Uber Eats prices (November 2026) and may differ in store. The cart on this site is a demo: to
          order for real, use Uber Eats or call {business.phone}.
        </p>
      )}
    </main>
  );
}
