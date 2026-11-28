import type { Metadata, Viewport } from "next";
import { Caveat, Fraunces, Instrument_Sans } from "next/font/google";
import "./globals.css";
import "./ui.css";
import "./hero.css";
import "./sections.css";
import "./home.css";
import "./home-extras.css";
import "./pages.css";
import "./menu.css";
import "./book.css";
import "./table-scene.css";
import "./passport.css";
import "./places.css";
import "./account.css";
import "./login.css";
import "./functions.css";
import { business, indexable, siteUrl } from "@/lib/content";
import { CartDrawer } from "@/components/CartDrawer";
import { LiveSync } from "@/components/LiveSync";
import { CartButton } from "@/components/CartButton";
import { Footer } from "@/components/Footer";
import { NavPill } from "@/components/NavPill";

// Title face: Fraunces with its SOFT axis (chunky, rounded serifs like the Kumo reference).
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
  display: "swap",
});

const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  display: "swap",
});

// Handwriting, for the name on the booking page's RESERVED card only.
const caveat = Caveat({
  variable: "--font-hand",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
  preload: false,
});

const description =
  "Brunch classics with a Lebanese touch, specialty coffee, smoothies and a licensed bar at Dernancourt Shopping Centre. Open daily 7:30am – 4:00pm.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Le Bon Coffee House & Bar | Dernancourt, SA",
    template: "%s | Le Bon Coffee House & Bar",
  },
  description,
  applicationName: "Le Bon Coffee House & Bar",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_AU",
    siteName: "Le Bon Coffee House & Bar",
    title: "Le Bon Coffee House & Bar | Dernancourt, SA",
    description,
    url: "/",
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "An iced matcha from Le Bon on a mound of matcha powder" }],
  },
  twitter: { card: "summary_large_image", title: "Le Bon Coffee House & Bar", description, images: ["/og.jpg"] },
  formatDetection: { telephone: true, address: true },
  // hidden from search engines until NEXT_PUBLIC_SITE_URL names the real address (lib/content)
  robots: { index: indexable, follow: indexable },
};

export const viewport: Viewport = {
  themeColor: "#a9cce3",
  width: "device-width",
  initialScale: 1,
};

// Structured data for the café. Hours are the Instagram hours: CONFIRM WITH VENUE.
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  name: business.name,
  alternateName: "Le Bon Coffee House & Bar",
  description,
  url: siteUrl,
  image: `${siteUrl}/og.jpg`,
  telephone: business.phone,
  servesCuisine: ["Brunch", "Lebanese", "Coffee"],
  priceRange: "$$",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Shop 29, Dernancourt Shopping Centre, 832/840 Lower North East Rd",
    addressLocality: "Dernancourt",
    addressRegion: "SA",
    postalCode: "5075",
    addressCountry: "AU",
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: business.opens,
      closes: business.closes,
    },
  ],
  sameAs: business.instagramActive ? [business.instagramUrl] : [],
  hasMenu: `${siteUrl}/menu/`,
  acceptsReservations: true,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU" className={`${fraunces.variable} ${instrument.variable} ${caveat.variable} antialiased`}>
      <body>
        <div id="top" />
        {children}
        <NavPill />
        <Footer />
        <CartButton floating />
        <CartDrawer />
        <LiveSync />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </body>
    </html>
  );
}
