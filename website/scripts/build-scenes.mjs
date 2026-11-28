/**
 * Cut-outs and a texture for the /book function and catering scenes:
 *   node scripts/build-scenes.mjs
 *
 * Everything comes from the client's own photos; nothing is generated.
 *   scene-cappuccino  the cappuccino on its saucer, from the client's
 *                     cappuccino-and-chai cut-out (_reference/v2/cutouts-google)
 *   scene-omelette    the omelette plate, from the client's omelette cut-out
 *   scene-benedict    the eggs benedict, from the client's cut-out
 *   scene-slate       the slate serving board in the enhanced biscoff waffle
 *                     photo: its clean band quilted at full resolution
 * Written to public/img and merged into data/images.json. Also run at the
 * end of build-images.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ref = (...p) => path.join(root, "_reference", "v2", ...p);

/** trim a transparent cut-out to its subject and centre it on a tight square */
async function squareCutout(input) {
  const trimmed = await sharp(input).trim({ threshold: 2 }).png().toBuffer();
  const { width, height } = await sharp(trimmed).metadata();
  const side = Math.round(Math.max(width, height) / 0.97);
  return sharp({ create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: trimmed, gravity: "centre" }])
    .png()
    .toBuffer();
}

/**
 * A crisp slate texture, from the real board in the biscoff waffle photo. The
 * board crosses that photo on a diagonal and only a thin band of it is clean and
 * in focus, so: level the board (rotate 30.4 degrees), take that band at full
 * resolution, and quilt it: many small patches of the band, randomly placed and
 * flipped, blended with feathered edges, then the lighting flattened. Every
 * pixel is the real slate's grain; nothing is upscaled, nothing repeats in a grid.
 */
async function slate() {
  const level = await sharp(ref("gpt-images", "enh-biscoff-waffle.png")).extract({ left: 700, top: 600, width: 900, height: 680 }).rotate(30.4).png().toBuffer();
  const band = { left: 320, top: 522, width: 680, height: 64 };
  const { data: raw, info } = await sharp(level).extract(band).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // first flatten the band's own sheen (so patches from its bright and dark ends match), and drop the odd crumb
  const soft = await sharp(raw, { raw: info }).blur(10).raw().toBuffer();
  const bandMean = [0, 0, 0];
  for (let i = 0; i < raw.length; i += 3) for (let c = 0; c < 3; c++) bandMean[c] += raw[i + c];
  for (let c = 0; c < 3; c++) bandMean[c] /= info.width * info.height;
  const src = Buffer.alloc(raw.length);
  for (let i = 0; i < raw.length; i += 3) {
    const crumb = raw[i] + raw[i + 1] + raw[i + 2] > soft[i] + soft[i + 1] + soft[i + 2] + 120;
    for (let c = 0; c < 3; c++) {
      const v = crumb ? soft[i + c] : raw[i + c];
      src[i + c] = Math.max(0, Math.min(255, Math.round((v / Math.max(1, soft[i + c])) * bandMean[c])));
    }
  }
  const W = 1200, H = 780, P = 60, STEP = 30;
  const acc = new Float64Array(W * H * 3);
  const wsum = new Float64Array(W * H);
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // raised-cosine weights so neighbouring patches blend with no seams
  const wt = new Float64Array(P * P);
  for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) wt[y * P + x] = (0.5 - 0.5 * Math.cos((2 * Math.PI * (x + 0.5)) / P)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (y + 0.5)) / P)) + 1e-4;
  for (let oy = -STEP; oy < H; oy += STEP) {
    for (let ox = -STEP; ox < W; ox += STEP) {
      const sx = Math.floor(rand() * (info.width - P));
      const sy = Math.floor(rand() * (info.height - P));
      const fx = rand() < 0.5, fy = rand() < 0.5;
      for (let y = 0; y < P; y++) {
        const ty = oy + y;
        if (ty < 0 || ty >= H) continue;
        for (let x = 0; x < P; x++) {
          const tx = ox + x;
          if (tx < 0 || tx >= W) continue;
          const px = sx + (fx ? P - 1 - x : x), py = sy + (fy ? P - 1 - y : y);
          const si = (py * info.width + px) * 3, ti = ty * W + tx, w = wt[y * P + x];
          acc[ti * 3] += src[si] * w; acc[ti * 3 + 1] += src[si + 1] * w; acc[ti * 3 + 2] += src[si + 2] * w;
          wsum[ti] += w;
        }
      }
    }
  }
  const quilt = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) quilt[i * 3 + c] = Math.round(acc[i * 3 + c] / wsum[i]);
  // flatten the lighting: divide out the low frequencies, keep the grain
  const blurred = await sharp(quilt, { raw: { width: W, height: H, channels: 3 } }).blur(30).raw().toBuffer();
  const mean = [0, 0, 0];
  for (let i = 0; i < quilt.length; i += 3) for (let c = 0; c < 3; c++) mean[c] += quilt[i + c];
  for (let c = 0; c < 3; c++) mean[c] /= W * H;
  const flat = Buffer.alloc(quilt.length);
  for (let i = 0; i < quilt.length; i += 3) for (let c = 0; c < 3; c++) flat[i + c] = Math.max(0, Math.min(255, Math.round((quilt[i + c] / Math.max(1, blurred[i + c])) * mean[c])));
  return sharp(flat, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

export async function buildScenes(manifest) {
  const cappuccinoCut = await sharp(ref("cutouts-google", "cappuccino-chai.webp")).extract({ left: 0, top: 0, width: 640, height: 560 }).png().toBuffer();
  const outputs = [
    ["scene-cappuccino", await squareCutout(cappuccinoCut), [240, 480], "A cappuccino on its saucer", "From the client's cappuccino-and-chai cut-out"],
    ["scene-omelette", await squareCutout(ref("cutouts-google", "omelette.webp")), [400, 800], "The Mediterranean omelette", "The client's omelette cut-out"],
    ["scene-benedict", await squareCutout(ref("cutouts-google", "eggs-benedict.webp")), [400, 800], "Eggs benedict", "The client's eggs benedict cut-out"],
    ["scene-slate", await slate(), [600, 1200], "A slate serving board", "The real slate board from the enhanced biscoff waffle photo: its clean, in-focus band, quilted at full resolution and lighting flattened"],
  ];
  for (const [id, buffer, widths, alt, note] of outputs) {
    const meta = await sharp(buffer).metadata();
    for (const w of widths) {
      const resized = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
      await resized.clone().avif({ quality: 60, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
      await resized.clone().webp({ quality: 86, alphaQuality: 92, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
    }
    const top = widths.at(-1);
    manifest[id] = { file: `/img/${id}`, widths, width: top, height: Math.round((top * meta.height) / meta.width), alt, source: "google", demo: true, note };
    process.stdout.write(`  ${id}  ${widths.join("/")}\n`);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildScenes(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
