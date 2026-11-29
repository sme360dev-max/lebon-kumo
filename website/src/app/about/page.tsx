import type { Metadata } from "next";
import Link from "next/link";
import { business, formatPrice, image, menu, menuItem, slugify } from "@/lib/content";
import { SiteHeader } from "@/components/SiteHeader";
import { Picture } from "@/components/Picture";
import { AboutMotion, Ornament } from "@/components/AboutMotion";
import { StoryScenes } from "@/components/StoryScenes";
import { IconArrowRight, IconArrowUpRight, IconCup, IconGlass, IconPlate } from "@/components/Icons";

export const metadata: Metadata = {
  title: "About",
  description:
    "Le Bon means the good. A coffee house and licensed bar in Dernancourt Shopping Centre: specialty coffee, an all-day brunch with a Lebanese touch, and a cabinet filled fresh every morning.",
  alternates: { canonical: "/about/" },
};

/** a link to one menu item (it opens on /menu), with the menu's own price */
function onMenu(section: string, name: string, label = name) {
  const item = menuItem(`${slugify(section)}--${slugify(name)}`);
  if (!item) throw new Error(`about: "${name}" is not in menu section "${section}"`);
  return { label, price: formatPrice(item.price), href: `/menu/?item=${item.id}` };
}
/** a link to a whole menu section, "from" its lowest price */
function onMenuSection(name: string, label: string) {
  const section = menu.find((s) => s.name === name);
  if (!section) throw new Error(`about: no menu section "${name}"`);
  return { label, price: `from ${formatPrice(Math.min(...section.items.map((i) => i.price)))}`, href: `/menu/?cat=${section.slug}` };
}

const day = [
  {
    time: "7:30",
    title: "First pour",
    line: "The machine’s warm before the doors open.",
    photo: image("about-0730"),
    lead: "On the plate",
    links: [onMenu("Coffee", "Cafe Latte"), onMenu("Small Bites", "Ham and Cheese Croissant")],
  },
  {
    time: "10:00",
    title: "Brunch, slowly",
    line: "Eggs, sourdough, and nobody rushing you.",
    photo: image("about-1000"),
    lead: "On the plate",
    links: [onMenu("All Day Breakfast", "Chilli Eggs")],
  },
  {
    time: "12:30",
    title: "The cabinet",
    line: "Croissants, banana bread and bagels, filled fresh.",
    photo: image("about-1230"),
    lead: "In the cabinet",
    links: [onMenu("Small Bites", "Ham and Cheese Croissant", "Croissants"), onMenu("Small Bites", "Banana Bread"), onMenuSection("Bagels and Brioches", "Bagels")],
    note: "filled fresh, every morning",
  },
  {
    time: "3:00",
    title: "Something cold",
    line: "An iced latte for the afternoon.",
    photo: image("about-1500"),
    lead: "In the glass",
    links: [onMenu("Iced", "Iced Latte")],
  },
];

const offer = [
  { Icon: IconCup, title: "Coffee", line: "Specialty espresso from open, iced drinks and smoothies." },
  { Icon: IconPlate, title: "Kitchen", line: "All-day breakfast and brunch with a Lebanese touch." },
  { Icon: IconGlass, title: "Bar", line: "Licensed: SA wines, local beers and cocktails." },
];

/**
 * About: an editorial page on the light background, top to bottom, no pinned or sideways sections.
 * Photos A1-A7 (Codex, logged in scripts/ai-manifest.json).
 *   1. the opening: the headline left, the intro right; then an asymmetric photo row (A1 large, A2 tall)
 *   2. Our story: centred
 *   3. A day at Le Bon: four photo cards in a staggered row
 *   4. the statement, then the shared table full-bleed
 *   5. the navy band: Coffee / Kitchen / Bar, one large outline of the logo's face bleeding off the edge
 *   6. Come say hello: the address and hours from business.json, directions and booking
 * Decoration, sparingly: two lamp-lit line scenes either side of "Our story" (components/StoryScenes.tsx),
 * three ink ornaments that draw themselves once, two handwritten notes, hairlines.
 */
export default function AboutPage() {
  const brunch = image("about-brunch");
  const pour = image("about-pour");
  const spread = image("about-spread");
  return (
    <main className="about">
      <SiteHeader tone="paper" />
      <AboutMotion />

      {/* 1) the opening */}
      <header className="aopen container" data-testid="about-head">
        <p className="about-kicker">LE BON · DERNANCOURT, SA</p>
        <div className="aopen-row">
          <h1 className="about-h1">
            It means <em>the good</em>.<span>We took it literally.</span>
          </h1>
          <p className="about-intro">
            A coffee house and licensed bar in Dernancourt Shopping Centre, run by Wael and Jomana: specialty coffee, an all-day brunch with a
            Lebanese touch, and a cabinet filled fresh every morning.
          </p>
        </div>
      </header>
      <div className="aphotos container" data-testid="about-photos">
        <figure className="aphotos-main aphoto" data-reveal="wipe">
          <Picture image={brunch} sizes="(min-width: 768px) 62vw, 100vw" alt={brunch.alt} priority />
        </figure>
        <figure className="aphotos-side aphoto" data-reveal="wipe">
          <Picture image={pour} sizes="(min-width: 768px) 31vw, 62vw" alt={pour.alt} />
        </figure>
        <p className="about-note aphotos-note">the good corner</p>
      </div>

      {/* 2) our story */}
      <section className="astory container" aria-labelledby="about-story" data-testid="about-story">
        <StoryScenes />
        <p className="about-label">OUR STORY</p>
        <h2 id="about-story" className="about-h2">
          A name with two meanings.
        </h2>
        <p className="about-copy">
          In French, <em>le bon</em> means &ldquo;the good&rdquo;. It&rsquo;s also a nod to Lebanon, and the flavours behind the menu. Rima helped
          shape it: the brunch you know, seasoned the Lebanese way.
        </p>
      </section>

      <hr className="about-rule container" />

      {/* 3) a day at Le Bon */}
      <section className="aday container" aria-labelledby="about-day" data-testid="about-day">
        <p className="about-label">A DAY AT LE BON</p>
        <div className="about-split">
          <h2 id="about-day" className="about-h2">
            From first pour to last call.
            <Ornament id="prop-cup-blue" className="aorn--cup" />
          </h2>
          <p className="about-copy">Doors open at 7:30. Here&rsquo;s how the day goes.</p>
        </div>
        <ol className="aday-cards" data-testid="day-cards">
          {day.map((stop, i) => (
            <li key={stop.time} className="aday-card" data-card={i} data-testid="day-card">
              <figure className="aday-photo aphoto" data-reveal="wipe">
                <Picture image={stop.photo} sizes="(min-width: 1024px) 22vw, (min-width: 640px) 44vw, 92vw" alt={stop.photo.alt} />
              </figure>
              <p className="aday-time" data-testid="day-time">
                {stop.time}
              </p>
              <h3 className="aday-title">{stop.title}</h3>
              <p className="aday-line">{stop.line}</p>
              <p className="aday-links" data-testid="day-links">
                <span className="aday-links-lead">{stop.lead}:</span>{" "}
                {stop.links.map((link, k) => (
                  <span key={link.href} className="aday-link">
                    <Link href={link.href}>
                      {link.label} <span className="aday-price">{link.price}</span>
                    </Link>
                    {k < stop.links.length - 1 && <span aria-hidden="true"> · </span>}
                  </span>
                ))}
              </p>
              {stop.note && <p className="about-note aday-note">{stop.note}</p>}
            </li>
          ))}
        </ol>
      </section>

      <hr className="about-rule container" />

      {/* 4) the statement, then the shared table full-bleed */}
      <section className="astate" aria-labelledby="about-statement" data-testid="about-statement">
        <div className="about-split container">
          <h2 id="about-statement" className="about-h2">
            Brunch you know. Seasoned the Lebanese way.
            <Ornament id="prop-plate-food" className="aorn--plate" />
          </h2>
          <p className="about-copy">
            The menu keeps the classics and seasons them the way they eat at home: labneh under the eggs, za&rsquo;atar on the bread, pomegranate
            where it belongs.
          </p>
        </div>
        <figure className="astate-photo aphoto" data-reveal="wipe" data-testid="about-spread">
          <Picture image={spread} sizes="100vw" alt={spread.alt} />
        </figure>
      </section>

      {/* 5) the navy band */}
      <section className="aband" aria-label="Coffee, kitchen and bar" data-testid="about-band">
        {/* the only decoration here: the face from the logo, as one large outline */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="aband-face" src="/brand/emblem-outline.svg" alt="" width="365" height="525" loading="lazy" decoding="async" />
        <ul className="aband-cols container">
          {offer.map(({ Icon, title, line }) => (
            <li key={title}>
              <Icon size={30} />
              <h3>{title}</h3>
              <p>{line}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* 6) come say hello */}
      <section className="ahello container" aria-labelledby="about-hello">
        <div className="about-split">
          <h2 id="about-hello" className="ahello-line">
            Come say hello.
            <Ornament id="prop-glass" className="aorn--glass" />
          </h2>
          <div className="about-copy">
            <address className="ahello-address" data-testid="about-address">
              {business.address}
            </address>
            <p className="ahello-hours" data-testid="about-hours">
              {business.hours}
            </p>
            <div className="ahello-actions">
              <a href={business.mapsUrl} target="_blank" rel="noopener noreferrer" className="pill pill-ink" data-testid="about-directions">
                Get directions <IconArrowUpRight size={15} />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              <Link href="/book/" className="pill pill-ghost" data-testid="about-book">
                Book a table <IconArrowRight size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
