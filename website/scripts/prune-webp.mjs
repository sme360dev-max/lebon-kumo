/**
 * Keeps one WebP per image: the largest width.
 *
 * Every browser the site targets decodes AVIF, so the responsive srcset is AVIF
 * only (components/Picture.tsx). WebP stays as the plain <img src> fallback, at
 * full size and full quality, for the rare browser without AVIF. The largest
 * WebP is also what the canvas liquid (lib/liquid-swirl.ts) and the image
 * scripts (build-widths, build-table, label-contrast) read, so it must stay.
 *
 * The AVIF files are never touched. Run at the end of `npm run images`, or alone:
 *   node scripts/prune-webp.mjs          (delete)
 *   node scripts/prune-webp.mjs --dry    (only report)
 */
import { readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dry = process.argv.includes("--dry");
const manifest = JSON.parse(await readFile(path.join(root, "src", "data", "images.json"), "utf8"));

let removed = 0;
let bytes = 0;
for (const entry of Object.values(manifest)) {
  const largest = Math.max(...entry.widths);
  for (const w of entry.widths) {
    if (w === largest) continue;
    const file = path.join(root, "public", `${entry.file}-${w}.webp`);
    const info = await stat(file).catch(() => null);
    if (!info) continue;
    bytes += info.size;
    removed++;
    if (!dry) await rm(file);
  }
}
console.log(`prune-webp: ${dry ? "would remove" : "removed"} ${removed} smaller WebP files (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
