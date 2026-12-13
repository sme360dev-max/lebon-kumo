@website/AGENTS.md

# Le Bon: working rules

- Layout: `website/` is the Next.js static site (code in `website/src/`), `backend/` is the Django API + admin (Render free, Supabase Postgres), `scripts/` holds repo-wide commands (`make help`), following `D:\Data\projects\lumi-lane-version2`. Paths below are relative to `website/` unless they start with `website/` or `backend/`.
- Two website modes (`src/lib/api.ts`): live when `NEXT_PUBLIC_API_BASE_URL` is set (accounts, bookings, enquiries, pickup orders and the Passport go to the backend), demo otherwise (localStorage only, as the client's original). Every feature must keep working in both; the e2e tests run the demo (`npm run build:demo`). The website reaches the backend only through that URL, never a database directly.
- The server is the authority in live mode: it prices orders from the database, gives stamps and redeems them. Menu item ids are the website's (`<section-slug>--<name-slug>`); `backend/menu/seed.py` mirrors the website's slugify.
- Website content: the café edits copy and photos in the admin (`backend/content`); `website/scripts/pull-content.mjs` pulls them before every live build and `src/lib/cms.ts` lays them over `src/data/*.json`. Editable fields are listed in `website/cms/fields.json`; after changing it, or the default copy of a listed field, run `npm run content:schema` (a unit test checks). Dishes are looked up by `item.key` (the menu.json name), never `item.name`.
- Commit locally only; the owner pushes and deploys. Hosting: website on Cloudflare Pages (root `website`, `npm run build`, output `out`, headers in `public/_headers`), backend on Render free (`backend/render.yaml`, env from `backend/.env.prod`), kept awake by the Cloudflare Worker in `scripts/keepalive/` (pings `/health/` every 5 minutes).
- Heavy source material (`_reference/`, `scripts/ai-src/`) stays on disk and is never committed (see `.gitignore`). What ships, and is committed, is the optimised output in `public/img/` and `src/data/images.json`.
- Images: the client's real photos come first (`_reference/v2/`, including `gpt-images/enh-*.png`, and assets derived from them). AI images are allowed only to fix a bad photo or fill a missing one, must look real (or match the illustration style they belong to), and every one is logged in `scripts/ai-manifest.json`.
- Assets: UI graphics and motion (boards, tickets, icons, transitions, textures) are built in code. People, food and scenes come from AI images (Codex first, the Canva connector as fallback). Never hand-draw people or food in SVG: if one is missing and no AI is available, use a simple placeholder, list it in the report and move on. Log every AI image in `scripts/ai-manifest.json`.
- Brand logos on dark backgrounds use the official white version (e.g. the Uber Eats wordmark on a navy button), never recoloured.
- The footer illustration is the client-supplied drawing `_reference/footer-2d/footer-final-v2.png`, with its real lettering and logo drawn in. Nothing is ever painted into it (the client said so). Phones show it whole; from 768px the approved 2:1 stretch `footer-2x1.png` (only its plain areas widened, every pixel from the original) sits whole in the centre of a band, its edges fading into flat colour bands from `footer-colors.json` (`website/scripts/build-footer.mjs`). Never overlay, mirror or redraw it, never crop or stretch it in CSS, and never upscale more than 1.15x.
- Facts: only what is in `src/data/business.json` and `src/data/menu.json`. Never invent a founding year, an owner story, awards, hours or prices.
- Gate before every commit: `make gate` (backend tests, then `npm run gate` in `website/`: typecheck, lint, unit, demo build, e2e).

## Design rules: never add

These read as "AI-made". Do not add them anywhere, and remove them if you find them:

- Pulsing or blinking status dots, a dot with a halo, "live" indicators. Open status is plain text, e.g. "Open today · 7:30am–4pm", with no dot and no red / green colour.
- Emoji, in copy or UI.
- Sparkle icons, magic-wand icons, star bursts.
- Floating blurred gradient blobs or orbs behind content.
- Outlined or filled pill "eyebrow" labels above headings (a plain small text line is fine).
- Glowing text (large soft text-shadows); a tight 1–2px legibility shadow on photos is the limit.
- Gradient borders, gradient text, neon outlines.
- Auto-added "New", "Popular", "Hot", "Bestseller" badges on menu items.
- Demo / status notes styled as chips with a dot: they are small grey text.

The only exception to "nothing blinks" is the typing cursor in the hero title, which stops when typing ends.
