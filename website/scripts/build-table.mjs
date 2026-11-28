/**
 * The booking page's table scene, cut from a real photo:  node scripts/build-table.mjs
 *
 * The asset comes from Le Bon's enhanced cappuccino-and-chai photo (nearly
 * top-down, on the café's terrazzo table). Nothing is generated. (The terrazzo
 * patch that sat behind the /login booklet was retired in round 5.)
 *   table-cup       the chai latte on its saucer, cut out along the saucer's
 *                   rim with a feathered edge (defringed) on transparency
 * Written to public/img and merged into data/images.json. Also run at the
 * end of build-images.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(root, "public", "img", "photo-cappuccino-chai-1600.webp"); // 1600 x 1280, already graded

/** the chai's saucer rim (source pixels): centre and radii of the ellipse */
const SAUCER = { cx: 1056, cy: 876, rx: 366, ry: 342 };

async function cup() {
  const { cx, cy, rx, ry } = SAUCER;
  const box = { left: cx - rx, top: cy - ry, width: rx * 2, height: ry * 2 };
  // an elliptical matte just inside the rim, feathered, so no table shows at the edge
  const matte = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}"><ellipse cx="${rx}" cy="${ry}" rx="${rx - 7}" ry="${ry - 7}" fill="#fff"/></svg>`),
  )
    .blur(2.2)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const rgb = await sharp(SOURCE).extract(box).removeAlpha().raw().toBuffer();
  const cut = await sharp(rgb, { raw: { width: box.width, height: box.height, channels: 3 } })
    .joinChannel(matte, { raw: { width: box.width, height: box.height, channels: 1 } })
    .png()
    .toBuffer();
  // stretch the slightly foreshortened saucer back to a circle: a true top-down setting
  return sharp(cut).resize(box.width, box.width, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
}

export async function buildTable(manifest) {
  const outputs = [
    ["table-cup", await cup(), [240, 480], "A chai latte on its saucer, from above", "Cut out of Le Bon's enhanced cappuccino-and-chai photo along the saucer rim, feathered edge"],
  ];
  for (const [id, buffer, widths, alt, note] of outputs) {
    const meta = await sharp(buffer).metadata();
    for (const w of widths) {
      const resized = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
      await resized.clone().avif({ quality: 62, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
      await resized.clone().webp({ quality: 88, alphaQuality: 94, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
    }
    const top = widths.at(-1);
    manifest[id] = { file: `/img/${id}`, widths, width: top, height: Math.round((top * meta.height) / meta.width), alt, source: "ai-edit", demo: true, note };
    process.stdout.write(`  ${id}  ${widths.join("/")}\n`);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildTable(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
