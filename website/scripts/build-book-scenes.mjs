/**
 * The Book page's painted scenes:  node scripts/build-book-scenes.mjs
 *
 * Source: _reference/r15/book/{table,function,catering}/ (Codex, round 15, in the footer illustration's
 * painted style; logged in scripts/ai-manifest.json). Each scene is one 2048x1365 painting delivered as
 * aligned layers on the same canvas (transparent PNGs). Here every layer is cropped to its own painted
 * box (plus a small margin), so a phone never decodes a dozen full-size canvases, and exported as AVIF +
 * WebP at the sizes the scene shows it (1x and 2x of a ~780px stage, and of a phone's ~390px stage).
 * The page places each one back on an aspect-locked stage from its box, in % of the canvas.
 * Writes content/book-scenes.json.
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "_reference", "r15", "book");
const OUT = path.join(root, "public", "book", "scenes");
const W = 2048;
const H = 1365;
const STAGES = [400, 800, 1200, 1600]; // stage widths the layers are exported for
const PAD = 4;

const order = (name) => {
  const m = name.match(/^(.*?)-?(\d+)?$/);
  return [m[1], Number(m[2] ?? 0)];
};

async function box(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) throw new Error(`${file}: empty layer`);
  x0 = Math.max(0, x0 - PAD);
  y0 = Math.max(0, y0 - PAD);
  x1 = Math.min(info.width - 1, x1 + PAD);
  y1 = Math.min(info.height - 1, y1 + PAD);
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1, full: info.width === W && info.height === H };
}

const pct = (v, of) => Number(((v / of) * 100).toFixed(3));
const scenes = {};
await mkdir(OUT, { recursive: true });
for (const scene of ["table", "function", "catering"]) {
  const files = (await readdir(path.join(SRC, scene))).filter((f) => f.endsWith(".png"));
  files.sort((a, b) => {
    const [na, ia] = order(a.replace(".png", ""));
    const [nb, ib] = order(b.replace(".png", ""));
    return na === nb ? ia - ib : na.localeCompare(nb);
  });
  const layers = {};
  for (const file of files) {
    const id = file.replace(".png", "");
    // the party's painted groups are replaced by one painted guest per guest (build-guests.mjs)
    if (scene === "function" && /^group-\d$/.test(id)) continue;
    // round 19: the hand-over is moved and split by build-guests.mjs (so the queue fits behind the customer)
    if (scene === "catering" && id === "handover") continue;
    const src = path.join(SRC, scene, file);
    const meta = await sharp(src).metadata();
    if (meta.width !== W || meta.height !== H) throw new Error(`${scene}/${file} is ${meta.width}x${meta.height}, not ${W}x${H}`);
    const base = id === "base";
    const b = base ? { left: 0, top: 0, width: W, height: H } : await box(src);
    let img = sharp(src).extract(b);
    if (base) img = img.removeAlpha();
    const buffer = await img.png().toBuffer();
    const widths = [...new Set(STAGES.map((s) => Math.min(b.width, Math.round((b.width / W) * s))))].filter((w) => w >= 24);
    const name = `${scene}-${id}`;
    for (const w of widths) {
      const r = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
      await r.clone().avif({ quality: base ? 55 : 58, effort: 6 }).toFile(path.join(OUT, `${name}-${w}.avif`));
      await r.clone().webp({ quality: base ? 80 : 82, effort: 5, alphaQuality: 90 }).toFile(path.join(OUT, `${name}-${w}.webp`));
    }
    layers[id] = {
      file: `/book/scenes/${name}`,
      widths,
      width: widths.at(-1),
      height: Math.round((widths.at(-1) * b.height) / b.width),
      // where it sits on the 2048x1365 canvas, in %
      box: { x: pct(b.left, W), y: pct(b.top, H), w: pct(b.width, W), h: pct(b.height, H) },
    };
    process.stdout.write(`  ${name.padEnd(22)} ${String(b.width).padStart(4)}x${String(b.height).padEnd(4)} at ${b.left},${b.top}  ${widths.join("/")}\n`);
  }
  scenes[scene] = layers;
}
await writeFile(path.join(root, "src", "data", "book-scenes.json"), JSON.stringify({ canvas: { width: W, height: H }, scenes }, null, 2) + "\n");
