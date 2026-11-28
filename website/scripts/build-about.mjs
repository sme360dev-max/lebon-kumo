/**
 * The About photos:  node scripts/build-about.mjs
 *
 * Source: _reference/about/A1-A7 (Codex, photoreal, approved by Ben; logged in scripts/ai-manifest.json),
 * exported as AVIF + WebP at the sizes the page shows them (and 2x where it is wider). A7 is cropped
 * to a wide band with the food centred (the navy band's full-bleed image). Merged into
 * data/images.json.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => path.join(root, "_reference", "about", f);
const NOTE = "AI image (Codex), photoreal, from a written brief of Le Bon's real props and menu; logged in scripts/ai-manifest.json";

export const ABOUT = [
  { id: "about-brunch", file: "A1-brunch-hero.png", widths: [640, 960, 1280, 1536], alt: "A brunch table by the window: smashed avocado and labneh eggs on sourdough, and a flat white" },
  { id: "about-pour", file: "A2-espresso-pour.png", widths: [400, 640, 900], alt: "Espresso pouring from the portafilter into a white cup on the machine" },
  { id: "about-0730", file: "A3-0730-latte.png", widths: [400, 640, 900, 1024], alt: "A latte with leaf art on the counter in the early sun, a croissant behind" },
  { id: "about-1000", file: "A4-1000-brunch.png", widths: [640, 960, 1280], alt: "Chilli scrambled eggs and cherry tomatoes on sourdough, a hand reaching for the fork" },
  { id: "about-1230", file: "A5-1230-cabinet.png", widths: [400, 640, 900, 1024], alt: "The cabinet: ham and cheese croissants, banana bread and smoked salmon bagels" },
  { id: "about-1500", file: "A6-1500-iced.png", widths: [400, 640, 900, 1024], alt: "An iced latte in a fluted glass with a striped straw, under a woven pendant" },
  // the band: the middle of the spread (where the food is), about 3:1
  { id: "about-spread", file: "A7-table-spread.png", crop: { left: 0, top: 262, width: 1536, height: 512 }, widths: [800, 1200, 1536], alt: "A shared table from above: a croissant passed across, labneh eggs, fattoush, banana bread and two coffees" },
];

export async function buildAbout(manifest) {
  for (const { id, file, crop, widths, alt } of ABOUT) {
    let img = sharp(src(file)).removeAlpha();
    if (crop) img = img.extract(crop);
    const buffer = await img.png().toBuffer();
    const meta = await sharp(buffer).metadata();
    const sizes = widths.filter((w) => w <= meta.width);
    for (const w of sizes) {
      const r = sharp(buffer).resize({ width: w, kernel: "lanczos3" }).sharpen({ sigma: 0.4 });
      await r.clone().avif({ quality: 52, effort: 6 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
      await r.clone().webp({ quality: 80, effort: 5 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
    }
    const top = sizes.at(-1);
    manifest[id] = { file: `/img/${id}`, widths: sizes, width: top, height: Math.round((top * meta.height) / meta.width), alt, source: "ai-new", demo: true, note: NOTE };
    process.stdout.write(`  ${id}  ${sizes.join("/")}  ${meta.width}x${meta.height}\n`);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildAbout(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
