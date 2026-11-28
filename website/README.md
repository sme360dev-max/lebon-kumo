# Le Bon Coffee House & Bar: "Kumo" demo site

A pitch demo for Le Bon (Dernancourt, SA) built by B&H Digital. Static Next.js site (code in `src/`). See the repository [README](../README.md) for the whole project.

## Run it

```bash
npm ci
cp .env.example .env.local   # live: talks to the backend at http://127.0.0.1:8000
npm run dev        # http://localhost:3210
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3210 |
| `npm run build` | Static export to `out/` (Cloudflare Pages ready) |
| `npm run typecheck` | Route types + `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (cart maths, Passport rules, booking validation) |
| `npm run e2e` | Playwright against the built `out/` folder (run `npm run build` first) |
| `npm run images` | Rebuild `public/img` + `src/data/images.json` from the source photos |
| `node scripts/shots.mjs <url> qa` | QA screenshots at 375 / 768 / 1440 |
| `node scripts/hero-frames.mjs <url> qa/hero-frames` | Hero frames 01–06 plus mid-swap frames |

## Where things live

- `src/data/business.json`, `src/data/menu.json`: the café's real details and menu. Edit these to change the site.
  - `business.json` → `meaning` says "'Lé Bon' — short for 'Lebanon' in French". // TODO confirm with client: that is inaccurate (Lebanon is *Liban* in French) and the site never shows it; the About page says *le bon* means "the good", and a nod to Lebanon.
- `src/data/site.json`: design wiring (hero drinks, colour fields, which photo goes with which dish).
- `src/data/images.json`: generated. Every image is tagged `source: uber | google | ai-edit | ai-new` and `demo: true`.
- `src/lib/content.ts`: the only place JSON is read; zod-validated, typed.
- `src/lib/cart.ts`, `src/lib/passport.ts`, `src/lib/booking.ts`: pure logic, unit tested.
- `src/lib/store.ts`: localStorage state (cart, Passport, bookings, demo accounts).
- `src/components/Hero.tsx` + `src/app/hero.css`: the Kumo orbit.
- `_reference/`: read-only source material from the client (never modified). `scripts/ai-src/`: exported AI image sheets. Both stay on disk only and are not committed (about 150 MB); `npm run images` needs them, `npm run build` does not.

## The hero: one photo, the liquid swirls

The hero is ONE studio photo (`scripts/ai-src/hero-base.png`): Le Bon's tall ribbed glass with the striped straw on
crushed ice, against a deep slate backdrop. The glass, ice and backdrop never change. For each drink, the image tool
edited the same photo; `scripts/hero-scene.mjs` aligns each edit to the base and takes ONLY the liquid area from it
(`qa/hero-scene-diff.json` shows 0 difference outside the liquid mask for every drink). The page then:

- draws the current drink's liquid on a canvas over the glass (`src/lib/liquid-swirl.ts`), and swirls the next one in
  through an animated noise mask that starts mid-glass;
- lays a cut-out of the same glass over the tiles so they pass behind it with no seam;
- runs the Kumo loop: light-blue panel, slide-down reveal with a slight push-in, UI fade, tiles flying in blank, the
  title typing in, the label on the glass, then a swirl every 3s, back to the panel after the sixth drink.

`node scripts/hero-loop.mjs <url> qa/hero-loop 23` records the loop every 250ms next to the Kumo reference frames.
`node scripts/zoom-check.mjs <url>` writes 200% crops of the glass and tile edges and every cut-out on dark and light.

## One photo grade

`scripts/grade.mjs` gives every food, drink and place photo the same look at build time (warm tone, lifted blacks,
soft highlight roll-off, matched saturation, light grain). Real dish photos are first re-lit and sharpened by the image
tool from the real photo (same dish, plate and plating), tagged `ai-edit`; originals stay in `_reference/`.
Ingredient tiles are clean cut-outs (`isolateCentre` + `defringe`: colour decontamination, 1.5px erode, 0.5px feather)
centred on cream (`onCream`).

## Live and demo

With `NEXT_PUBLIC_API_BASE_URL` set at build time (`.env.local`, or the host's env), the site is live: accounts,
table bookings, function / catering quote requests, pickup orders (paid at the counter) and the Le Bon Passport go to
the Django backend in `../backend`, and menu prices and sold-out items come from its admin (`src/lib/api.ts`,
`src/lib/store.ts`, `src/components/LiveSync.tsx`). Without it, or with `npm run build:demo`, everything runs in the
visitor's browser only, nothing is sent, ordered or charged, and each feature says so on screen. The e2e tests run
the demo; `npm run gate` builds it.

**Add to Apple Wallet (UI only).** /passport and the signed-in account panel show the badge; it opens a sheet with
a Wallet-style preview of the member's pass. "Add" calls `walletService.addPass(member)` (`src/lib/wallet.ts`). The
demo implementation only shows "Apple Wallet pass coming soon." A real pass is a signed `.pkpass`, which needs a
server with the Pass Type ID certificate: the backend implements a `WalletService` that fetches the member's
`.pkpass` and exports it as `walletService`; no UI changes. Apple's official badge artwork comes with Apple's badge
licence: once the business accepts it, put the SVG at `public/brand/add-to-apple-wallet.svg` and set
`OFFICIAL_BADGE = true` in `src/components/WalletButton.tsx` (the stand-in already has the badge's proportions).

## To confirm with the client before launch

- **Opening hours.** Sources conflict. The site uses the Instagram hours (open daily 7:30am – 4:00pm); the shopping
  centre listing says Sat–Sun close at 5:00pm.
- **Prices.** Menu prices are Uber Eats prices (Nov 2026) and may include a delivery markup.
- **Images tagged `ai-new` / `ai-edit`.** The hero photo and its six liquids, the ingredient cut-outs (`ing-*`, `cut-*`),
  the footer storefront illustration (`footer-storefront`) and the
  Minty Matcha, Salted Caramel, Labneh Eggs, Bon Breakfast and Falafel Feast menu photos are generated; the dish photos
  tagged `ai-edit` are Le Bon's own photos re-lit by the image tool. A real studio shoot (one glass on ice, six drinks,
  ingredients on cream) would replace them one for one.
- **Domain.** `siteUrl` in `src/lib/content.ts` is a placeholder (`https://lebon.example`).
