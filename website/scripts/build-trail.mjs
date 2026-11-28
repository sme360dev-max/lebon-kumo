/**
 * The Explore trail dishes (home):  node scripts/build-trail.mjs
 *
 * Clean cut-outs of Le Bon's enhanced photos (background removed in Canva,
 * scripts/ai-src/trail/*.png), defringed, graded like every other photo and
 * centred on a transparent square, then written to public/img and merged into
 * data/images.json as trail-<name>. Also run at the end of build-images.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { defringe, fromRaw, grade, toRaw } from "./grade.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const TRAIL = [
  ["smashed-avocado", "Smashed Avocado on sourdough with beetroot hummus and feta"],
  ["chilli-eggs", "Chilli Eggs with cherry tomatoes and shaved parmesan"],
  ["iced-latte", "An iced latte in Le Bon's ribbed glass"],
  ["biscoff-waffle", "Waffles with ice cream and Biscoff"],
  ["berry-bliss", "Berry Bliss smoothie in Le Bon's ribbed glass"],
];

export async function buildTrail(manifest) {
  for (const [name, alt] of TRAIL) {
    const file = path.join(root, "scripts", "ai-src", "trail", `${name}.png`);
    const trimmed = await sharp(file).trim({ threshold: 2 }).png().toBuffer();
    let img = await toRaw(sharp(trimmed));
    img = defringe(img, { erode: 1, feather: 0.5 });
    img = grade(img, { seed: `trail-${name}`, grain: 0.006 });
    const subject = await fromRaw(img).png().toBuffer();
    const { width, height } = await sharp(subject).metadata();
    const side = Math.round(Math.max(width, height) / 0.97); // tight square, like Lumi's dish images
    const square = await sharp({ create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: subject, gravity: "centre" }])
      .png()
      .toBuffer();
    const id = `trail-${name}`;
    const widths = [400, 800];
    for (const w of widths) {
      const resized = sharp(square).resize({ width: w, kernel: "lanczos3" });
      await resized.clone().avif({ quality: 60, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
      await resized.clone().webp({ quality: 86, alphaQuality: 92, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
    }
    manifest[id] = {
      file: `/img/${id}`,
      widths,
      width: 800,
      height: 800,
      alt,
      source: "ai-edit",
      demo: true,
      note: "Le Bon's enhanced photo, background removed and defringed for the home Explore trail",
    };
    process.stdout.write(`  ${id}  ${widths.join("/")}\n`);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildTrail(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
