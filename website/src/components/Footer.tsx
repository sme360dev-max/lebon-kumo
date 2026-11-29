import Link from "next/link";
import { business } from "@/lib/content";
import { live } from "@/lib/api";
import { IconArrowRight, IconArrowUp, IconInstagram } from "@/components/Icons";
import { DrawOnEnter } from "@/components/LineArt";
import { FooterStorefront } from "@/components/FooterStorefront";

const explore = [
  ["About", "/about/"],
  ["Menu", "/menu/"],
  ["Visit Us", "/visit/"],
  ["Book a Table", "/book/"],
  ["Le Bon Passport", "/passport/"],
  ["Functions & Catering", "/book/?type=function"],
] as const;

const Arrow = () => <IconArrowRight size={18} />;

/**
 * The footer, one light-blue band top to bottom: a closing line + book, then the
 * logo as the focal point of the left column with "Everything's good here." and
 * the address, the explore links and the visit details; then the shopfront
 * illustration as a short full-width band; then the copyright row and, at the
 * very bottom, the demo note.
 */
export function Footer() {
  return (
    <footer className="lfooter" data-testid="footer">
      <DrawOnEnter className="lfooter-inner" threshold={0.12}>
        <div className="lfooter-close">
          <p className="lfooter-close-line">See you in Dernancourt.</p>
          <Link href="/book/" className="lfooter-cta" data-testid="footer-book">
            Book a table <Arrow />
          </Link>
        </div>
        <div className="lfooter-grid">
          <div className="lfooter-brand" data-testid="footer-brand">
            <Link href="/" aria-label="Le Bon Coffee House & Bar: home" className="lfooter-logo" data-rise>
              <span className="mark mark-logo block w-full" />
            </Link>
            <p className="lfooter-slogan" data-rise>
              Everything&rsquo;s good here.
            </p>
            <p className="lfooter-address" data-rise>
              {business.address}
            </p>
          </div>

          <nav aria-label="Footer">
            <h2 className="lfooter-label">Explore</h2>
            <ul className="mt-4 flex flex-col">
              {explore.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="lfooter-link">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <section aria-labelledby="footer-visit">
            <h2 id="footer-visit" className="lfooter-label">
              Visit
            </h2>
            <address className="lfooter-muted mt-5 not-italic">
              {business.addressLines.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
            {/* Instagram hours: confirm with the venue before launch */}
            <p className="lfooter-muted mt-4">{business.hours}</p>
            <ul className="mt-3 flex flex-col">
              <li>
                <a href={business.phoneHref} className="lfooter-link tabular-nums">
                  {business.phone}
                </a>
              </li>
              <li>
                <a href={business.mapsUrl} target="_blank" rel="noopener noreferrer" className="lfooter-link">
                  Get directions<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
              <li>
                <a href={business.orderUrl} target="_blank" rel="noopener noreferrer" className="lfooter-link">
                  Order on Uber Eats<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            </ul>
            {/* social icons: Instagram is the only account, and it is suspended for now */}
            {business.instagramActive && (
              <ul aria-label="Social media" className="mt-5 flex gap-3">
                <li>
                  <a
                    href={business.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Le Bon on Instagram"
                    className="grid h-11 w-11 place-items-center rounded-full border border-[rgb(20_39_58/0.3)] transition-colors hover:bg-ink hover:text-white"
                  >
                    <IconInstagram size={18} />
                  </a>
                </li>
              </ul>
            )}
          </section>
        </div>
      </DrawOnEnter>
      {/* the shopfront: a short band, full width */}
      <FooterStorefront />
      <div className="lfooter-inner lfooter-inner--bar">
        <div className="lfooter-bar">
          <p className="shrink-0">&copy; 2026 Le Bon Coffee House &amp; Bar</p>
          <ul aria-label="Policies (pages coming soon)">
            <li title="Coming soon">Terms &amp; Conditions</li>
            <li title="Coming soon">Privacy Policy</li>
          </ul>
          <a href="#top" className="lfooter-top">
            Back to top <IconArrowUp size={16} />
          </a>
        </div>
      </div>
      <p className="lfooter-demo">
        {live
          ? "Pickup orders are paid in store. Table bookings and quotes are confirmed by phone."
          : "Demo website: the cart, bookings, accounts and the Passport run in your browser only; menu prices are Uber Eats prices."}{" "}
        {business.barNote}
      </p>
    </footer>
  );
}
