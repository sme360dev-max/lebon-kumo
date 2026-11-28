/**
 * The footer illustration:  node scripts/build-footer.mjs
 *
 * Source: _reference/footer-2d/footer-final.png (1672x941), the client-approved illustration of Le
 * Bon's shopfront, supplied with its real lettering and logo already drawn in (the wall sign, the
 * "Le Bon • Coffee House & Bar •" fascia, the umbrellas). Nothing is overlaid, masked, mirrored or
 * extended: the site only crops it.
 *   footer-final-wide   desktop: rows 120-860 at full width (~2.26:1), the wall logo, the fascia and
 *                       the whole shopfront kept (only sky and ground are cropped)
 *   footer-final-phone  phones: a 4:3 crop on the wall logo, the fascia and the door (1080 wide, so
 *                       the fascia's capitals render >= 11px tall at 360)
 * AVIF + WebP at display sizes, never wider than the source (the page never upscales it more than
 * 1.15x: above that it is capped and centred on the footer's light blue, `SKY`).
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "_reference", "footer-2d", "footer-final.png");
const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";
const NOTE = "Client-supplied illustration (footer-final.png), lettering and logo drawn in by the client; cropped only";

export const FOOTER = [
  { id: "footer-final-wide", crop: { left: 0, top: 120, width: 1672, height: 740 }, widths: [800, 1200, 1672] },
  { id: "footer-final-phone", crop: { left: 290, top: 100, width: 1080, height: 810 }, widths: [390, 780, 1080] },
];

export async function buildFooter(manifest) {
  for (const old of Object.keys(manifest)) if (old.startsWith("footer-")) delete manifest[old];
  for (const { id, crop, widths } of FOOTER) {
    const art = await sharp(SRC).extract(crop).removeAlpha().png().toBuffer();
    for (const w of widths) {
      const r = sharp(art).resize({ width: w, kernel: "lanczos3" });
      await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
      await r.clone().webp({ quality: 82, effort: 5 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
    }
    const top = widths.at(-1);
    manifest[id] = { file: `/img/${id}`, widths, width: top, height: Math.round((top * crop.height) / crop.width), alt: ALT, source: "client", demo: true, note: NOTE };
    process.stdout.write(`  ${id}  ${crop.width}x${crop.height}\n`);
  }
  // the light blue the capped desktop picture is centred on: the sky at the picture's top right
  const { data } = await sharp(SRC).extract({ left: 1560, top: 40, width: 100, height: 40 }).removeAlpha().resize(1, 1).raw().toBuffer({ resolveWithObject: true });
  process.stdout.write(`  sky #${[...data].map((v) => v.toString(16).padStart(2, "0")).join("")}\n`);
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildFooter(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
