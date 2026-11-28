/**
 * Picks the hero label colour per drink by contrast (WCAG AA):
 * measures the liquid right behind the label on each drink's liquid patch and
 * chooses ink (#14273a) or white, whichever has the higher contrast ratio.
 * Writes data/hero-scene.json → labelTones. Run by build-images, or alone:
 *   node scripts/label-contrast.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lin = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const INK = luminance([0x14, 0x27, 0x3a]);
const WHITE = 1;

export async function labelContrast() {
  const scenePath = path.join(root, "src", "data", "hero-scene.json");
  const scene = JSON.parse(await readFile(scenePath, "utf8"));
  const images = JSON.parse(await readFile(path.join(root, "src", "data", "images.json"), "utf8"));
  const site = JSON.parse(await readFile(path.join(root, "src", "data", "site.json"), "utf8"));
  const tones = {};
  for (const drink of site.heroDrinks) {
    const asset = images[drink.liquid];
    const file = path.join(root, "public", `${asset.file}-${asset.widths.at(-1)}.webp`);
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const k = info.width / scene.liquidBox.width;
    // the label block: name, price and the cart button, ~240 x 150 scene px around the anchor
    const cx = (scene.label.x - scene.liquidBox.left) * k, cy = (scene.label.y - scene.liquidBox.top) * k;
    const hw = 120 * k, hh = 75 * k;
    const blocks = [];
    // every 12px block behind the label: the text must pass on the worst one
    const step = Math.max(2, Math.round(12 * k));
    for (let y = Math.round(cy - hh); y < cy + hh; y += step) {
      for (let x = Math.round(cx - hw); x < cx + hw; x += step) {
        let r = 0, g = 0, b = 0, c = 0;
        for (let yy = y; yy < y + step; yy++) for (let xx = x; xx < x + step; xx++) {
          const i = (yy * info.width + xx) * 4;
          if (data[i + 3] < 200) continue;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; c++;
        }
        if (c) blocks.push([r / c, g / c, b / c]);
      }
    }
    // a soft halo behind the label (pale for ink text, navy for light text):
    // the smallest opacity that gets the worst block to AA 4.5:1
    const NAVY = [0x14, 0x27, 0x3a];
    const worst = (tone, alpha) =>
      Math.min(
        ...blocks.map((rgb) => {
          const target = tone === "ink" ? [255, 255, 255] : NAVY;
          const mixed = rgb.map((v, j) => v * (1 - alpha) + target[j] * alpha);
          return ratio(luminance(mixed), tone === "ink" ? INK : WHITE);
        }),
      );
    const needed = (tone) => {
      for (let alpha = 0; alpha <= 0.95; alpha += 0.05) if (worst(tone, alpha) >= 4.6) return +alpha.toFixed(2);
      return 0.95;
    };
    const inkAlpha = needed("ink"), lightAlpha = needed("light");
    const tone = inkAlpha <= lightAlpha ? "ink" : "light";
    const halo = tone === "ink" ? inkAlpha : lightAlpha;
    const avg = blocks.reduce((s, rgb) => s.map((v, j) => v + rgb[j] / blocks.length), [0, 0, 0]);
    tones[drink.key] = {
      tone,
      halo,
      contrast: +worst(tone, halo).toFixed(2),
      background: "#" + avg.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""),
    };
  }
  scene.labelTones = tones;
  await writeFile(scenePath, JSON.stringify(scene, null, 2) + "\n");
  return tones;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.table(await labelContrast());
}
