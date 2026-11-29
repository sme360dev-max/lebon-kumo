/**
 * The footer illustration:  node scripts/build-footer.mjs
 *
 * Sources (_reference/footer-2d/):
 *   footer-final-v2.png  (1536x1024) the client-supplied illustration of Le Bon's shopfront, with its real
 *                        lettering and logo drawn in (the wall sign, the fascia, the umbrellas).
 *   footer-2x1.png       (2048x1024) the same painting widened to 2:1 by Codex with a content-aware stretch
 *                        (logged in scripts/ai-manifest.json): nothing new is painted, every pixel comes from the
 *                        original; only the plain wall, the sky, the fence panels and the paving were widened,
 *                        the shop, the sign, the umbrellas, the tree and the roof are untouched in shape.
 *   footer-colors.json   the flat colours the band continues the scene with on either side (sky, paving, kerb,
 *                        road) and the heights of their lines at the picture's left and right edges.
 * Outputs: public/img/footer/ (AVIF + WebP, never wider than their source) and content/footer-colors.json
 *   footer-2x1    768px and up: the 2:1 painting, at 1024, 1536 and 2048 wide
 *   footer-phone  phones: the original 3:2 painting, whole, at 480, 768 and 1080 wide
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(root, "_reference", "footer-2d");
const OUT = path.join(root, "public", "img", "footer");
const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";

export const FOOTER = [
  {
    id: "footer-2x1",
    src: "footer-2x1.png",
    widths: [1024, 1536, 2048],
    note: "The client's illustration (footer-final-v2.png) widened to 2:1 by a content-aware stretch of its plain areas only (Codex; nothing painted in; logged in scripts/ai-manifest.json)",
  },
  { id: "footer-phone", src: "footer-final-v2.png", widths: [480, 768, 1080], note: "Client-supplied illustration (footer-final-v2.png), lettering and logo drawn in by the client; whole, not cropped" },
];

export async function buildFooter(manifest) {
  for (const old of Object.keys(manifest)) if (old.startsWith("footer-")) delete manifest[old];
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const { id, src, widths, note } of FOOTER) {
    const file = path.join(DIR, src);
    const { width, height } = await sharp(file).metadata();
    for (const w of widths) {
      if (w > width) throw new Error(`${id}: ${w} is wider than its source (${width})`);
      const r = sharp(file).removeAlpha().resize({ width: w, kernel: "lanczos3" });
      await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(OUT, `${id}-${w}.avif`));
      await r.clone().webp({ quality: 82, effort: 5 }).toFile(path.join(OUT, `${id}-${w}.webp`));
    }
    const top = widths.at(-1);
    manifest[id] = { file: `/img/footer/${id}`, widths, width: top, height: Math.round((top * height) / width), alt: ALT, source: "client", demo: true, note };
    process.stdout.write(`  ${id}  ${width}x${height}  ${widths.join("/")}\n`);
  }
  // the band's side colours, for components/FooterStorefront.tsx
  const colors = JSON.parse(await readFile(path.join(DIR, "footer-colors.json"), "utf8"));
  // measured on footer-2x1.png's right edge: the paving starts under the fence's light base, at row 837 (not 848)
  colors.pavingTopY.right = Number((837 / 1024).toFixed(4));
  await writeFile(path.join(root, "src", "data", "footer-colors.json"), JSON.stringify(colors, null, 2) + "\n");
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildFooter(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
