/**
 * Responsive widths for every image:  node scripts/build-widths.mjs
 *
 * Adds the smaller widths the site actually displays (and an 1800px step for
 * the hero photo) to every entry of data/images.json, each downscaled from
 * that image's largest existing file, in AVIF + WebP. The browser then picks
 * the right file from srcset; nothing is re-graded, so every image looks the
 * same, only lighter. Run after build-images (it is the last step there).
 */
import { readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** extra widths per kind of image; only widths smaller than the largest one are added */
function extras(id, widths) {
  if (id === "hero-scene") return [1200, 1800];
  if (id.startsWith("hero-liquid")) return []; // drawn on a canvas at its largest size
  if (id === "hero-glass-front") return [240];
  if (id.startsWith("photo-")) return [240, 320, 640];
  if (id.startsWith("trail-") || id.startsWith("scene-") || id.startsWith("table-")) return [160, 240];
  if (id.startsWith("ing-")) return [120];
  return widths.length === 1 && widths[0] >= 960 ? [Math.round(widths[0] / 2)] : [];
}

export async function buildWidths(manifest) {
  let added = 0;
  for (const [id, entry] of Object.entries(manifest)) {
    const largest = Math.max(...entry.widths);
    const want = extras(id, entry.widths).filter((w) => w < largest && !entry.widths.includes(w));
    if (!want.length) continue;
    const source = path.join(root, "public", `${entry.file}-${largest}.webp`);
    try {
      await access(source);
    } catch {
      continue;
    }
    const input = await readFile(source);
    for (const w of want) {
      const resized = sharp(input).resize({ width: w, kernel: "lanczos3" });
      await resized.clone().avif({ quality: 62, effort: 4 }).toFile(path.join(root, "public", `${entry.file}-${w}.avif`));
      await resized.clone().webp({ quality: 86, alphaQuality: 92, effort: 4 }).toFile(path.join(root, "public", `${entry.file}-${w}.webp`));
      added += 1;
    }
    entry.widths = [...new Set([...entry.widths, ...want])].sort((a, b) => a - b);
  }
  process.stdout.write(`  responsive widths: ${added} files added\n`);
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildWidths(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
