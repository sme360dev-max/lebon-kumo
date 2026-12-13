import type { Metadata } from "next";
import Link from "next/link";
import { business, copy, image } from "@/lib/content";
import { SiteHeader } from "@/components/SiteHeader";
import { HoursTable, VisitMap, VisitStatus } from "@/components/VisitParts";
import { UberEatsButton } from "@/components/UberEatsLogo";
import { IconArrowUpRight, IconPhone } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Visit",
  description: `Find Le Bon Coffee House & Bar at ${business.address}. ${business.hours}.`,
  alternates: { canonical: "/visit/" },
};

export default function VisitPage() {
  return (
    <main>
      <SiteHeader tone="paper" />

      {/* status header */}
      <header className="vhead container">
        <h1 className="pg-eyebrow">{copy.visit.kicker}</h1>
        <VisitStatus />
        <address className="vhead-address">{business.address}</address>
        <div className="vhead-actions">
          <a href={business.mapsUrl} target="_blank" rel="noopener noreferrer" className="pill pill-ink" data-testid="link-google-maps">
            Google Maps <IconArrowUpRight size={15} />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a href={business.appleMapsUrl} target="_blank" rel="noopener noreferrer" className="pill pill-ghost" data-testid="link-apple-maps">
            Apple Maps <IconArrowUpRight size={15} />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a href={business.phoneHref} className="pill pill-ghost" data-testid="link-call">
            <IconPhone size={15} /> Call {business.phone}
          </a>
        </div>
      </header>

      {/* the map */}
      <section className="container vmap-section" aria-label="Map">
        <VisitMap photo={image("photo-storefront")} />
      </section>

      {/* hours */}
      <section className="container vinfo" aria-labelledby="hours-title">
        <div className="vinfo-hours">
          <h2 id="hours-title" className="pg-h2">
            {copy.visit.hoursTitle}
          </h2>
          <HoursTable />
          <p className="pg-quiet">{copy.visit.hoursNote}</p>
        </div>
      </section>

      {/* final strip */}
      <section className="vstrip" aria-label="Order or book">
        <div className="container vstrip-inner">
          <p className="vstrip-line">{copy.visit.strip}</p>
          <div className="vstrip-actions">
            <UberEatsButton onDark testId="visit-uber" />
            <Link href="/book/" className="pill pill-sky" data-testid="visit-book">
              Book a table
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
