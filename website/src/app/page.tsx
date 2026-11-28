import { heroDrinks, heroScene, heroTitle, image } from "@/lib/content";
import { preloadImage } from "@/lib/preload";
import { Hero } from "@/components/Hero";
import { SiteHeader } from "@/components/SiteHeader";
import { ExploreTrail } from "@/components/ExploreTrail";
import { ExploreLinks } from "@/components/ExploreLinks";
import { InlineStory, type ScatterPhoto, type StoryPart } from "@/components/InlineStory";

/** The five dishes the Explore trail drops (clean cut-outs of Le Bon's enhanced photos). */
const trailDishes = ["smashed-avocado", "chilli-eggs", "iced-latte", "biscoff-waffle", "berry-bliss"].map((name) => image(`trail-${name}`));

/**
 * The story sentence: words and inline photo pills, in reading order.
 * It ends "at Dernancourt." because the data doesn't say "made fresh every day".
 */
const storyParts: StoryPart[] = [
  { text: "Brunch" },
  { pill: "brunch", name: "A big breakfast plate", image: image("ig-brunch-s") },
  { text: "with a" },
  { pill: "latte", name: "A flat white with latte art", image: image("ig-latte-s") },
  { text: "Lebanese touch,", accent: true },
  { pill: "pancakes", name: "Pancakes with berry compote", image: image("ig-pancakes-s") },
  { text: "at Dernancourt." },
];

/**
 * Four prints around the sentence, from the client's own Instagram video (the
 * sharpest frame of each shot, one cinematic grade: scripts/build-instagram.mjs):
 * latte art, a brunch plate, pancakes, a takeaway at the rainy window. Each
 * inline pill has its match on the table; the pills use the same set.
 */
const scatter: ScatterPhoto[] = [
  { key: "brunch", image: image("ig-brunch-p"), side: "left", top: 2, inset: 3.5, width: 264, tilt: -4, speed: 1.1, caption: "Lebanese roots, Aussie brunch", match: "brunch" },
  { key: "coffee", image: image("ig-latte-s"), side: "left", top: 60, inset: 8, width: 214, tilt: 3, speed: 0.85, caption: "Open daily from 7:30am", match: "latte" },
  { key: "sweet", image: image("ig-pancakes-p"), side: "right", top: 0, inset: 4, width: 252, tilt: 4, speed: 1, caption: "Pancakes, berry compote", match: "pancakes" },
  { key: "takeaway", image: image("ig-takeaway-s"), side: "right", top: 58, inset: 8.5, width: 220, tilt: -3, speed: 1.2, caption: "Takeaway, rain or shine" },
];

const links = [
  { id: "home-explore-menu", title: "Menu", href: "/menu/", line: "All day breakfast, lunch, coffee, smoothies and shakes.", image: image("photo-chilli-eggs") },
  { id: "home-explore-book", title: "Book a Table", href: "/book/", line: "Plan breakfast, brunch or lunch at our Dernancourt corner.", image: image("photo-cappuccino-chai") },
  { id: "home-explore-passport", title: "Le Bon Passport", href: "/passport/", line: "One stamp for every order. Eight stamps, a free coffee.", image: image("photo-iced-latte") },
];

/**
 * Home, built like Lumi Lane V1's: the hero, the story (one large sentence
 * with inline photo pills), "Explore Le Bon" (mouse trail) with three links, then the footer.
 */
export default function HomePage() {
  // the LCP image: the hero photo, at the size the hero shows it
  preloadImage(heroScene.photo, "(orientation: portrait) 124vh, 100vw");
  return (
    <main>
      {/* a) the Kumo hero, full bleed */}
      <Hero drinks={heroDrinks} scene={heroScene} title={heroTitle} header={<SiteHeader tone="field" />} />

      {/* b) the story */}
      <InlineStory parts={storyParts} scatter={scatter} />

      {/* c) Explore Le Bon: the mouse trail, then d) three links */}
      <section aria-labelledby="home-explore" className="explore" data-testid="home-explore">
        <ExploreTrail dishes={trailDishes} />
        <div className="home-body home-body--links">
          <ExploreLinks links={links} />
        </div>
      </section>
    </main>
  );
}
