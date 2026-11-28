/**
 * Free-floating ingredient cut-outs for the hero:  node scripts/build-cutouts.mjs
 *
 * The hero used to show each ingredient centred on a white rounded card. Now
 * every ingredient is a transparent cut-out, like a real prop floating in the
 * studio: the same ingredient crops as the old tiles (data/site.json
 * tileCuts, from the generated flat-lays in scripts/ai-src/), cleaned
 * (neighbours dropped, edges decontaminated, eroded and feathered so there is
 * no halo on the dark backdrop), trimmed, then given ONE soft contact shadow
 * baked into the image (so nothing is filtered at run time).
 *
 * Writes public/img/cut-<name>-<w>.{avif,webp} at 160/240/360/480 and merges
 * the entries into data/images.json. Also run at the end of build-images.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { defringe, fromRaw, grade, isolateCentre, toRaw } from "./grade.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ai = (...p) => path.join(root, "scripts", "ai-src", ...p);
const SIZE = 480;
const WIDTHS = [160, 240, 360, 480];

/** the subject trimmed, scaled into the square, with a soft contact shadow under it */
async function floating(img) {
  const trimmed = await fromRaw(img).trim({ threshold: 1 }).png().toBuffer();
  const meta = await sharp(trimmed).metadata();
  const fill = 0.84;
  const scale = (SIZE * fill) / Math.max(meta.width, meta.height);
  const w = Math.max(1, Math.round(meta.width * scale));
  const h = Math.max(1, Math.round(meta.height * scale));
  const subject = await sharp(trimmed).resize(w, h, { kernel: "lanczos3" }).sharpen({ sigma: 0.6 }).png().toBuffer();
  const left = Math.round((SIZE - w) / 2);
  const top = Math.round((SIZE - h) / 2 - SIZE * 0.025);
  // contact shadow: the subject's silhouette squashed toward its base, blurred, low and soft
  const alpha = await sharp(subject).extractChannel("alpha").raw().toBuffer();
  const squashH = Math.max(1, Math.round(h * 0.55));
  const squashed = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } }).resize(w, squashH, { fit: "fill" }).blur(SIZE * 0.028).linear(0.42, 0).extractChannel(0).raw().toBuffer();
  const shadow = await sharp({ create: { width: w, height: squashH, channels: 3, background: "#08121d" } })
    .joinChannel(squashed, { raw: { width: w, height: squashH, channels: 1 } })
    .png()
    .toBuffer();
  return sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: shadow, left, top: Math.min(SIZE - squashH, top + h - Math.round(squashH * 0.72)) },
      { input: subject, left, top },
    ])
    .png()
    .toBuffer();
}

export async function buildCutouts(manifest) {
  const site = JSON.parse(await readFile(path.join(root, "src", "data", "site.json"), "utf8"));
  const wanted = new Set(site.heroDrinks.flatMap((d) => d.tiles));
  for (const [id, sheet, left, top, size, alt] of site.tileCuts) {
    if (!wanted.has(id)) continue;
    const file = ai(`flatlay-${sheet}-cut.png`);
    const meta = await sharp(file, { limitInputPixels: false }).metadata();
    const l = Math.max(0, Math.min(meta.width - size, left));
    const t = Math.max(0, Math.min(meta.height - size, top));
    let img = await toRaw(sharp(file, { limitInputPixels: false }).extract({ left: l, top: t, width: size, height: size }));
    img = defringe(isolateCentre(img), { erode: 1.5, feather: 0.5 });
    img = grade(img, { seed: id, grain: 0.006, warmth: 0.3 });
    const buffer = await floating(img);
    const name = id.replace(/^ing-/, "cut-");
    for (const w of WIDTHS) {
      const resized = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
      await resized.clone().avif({ quality: 62, effort: 4 }).toFile(path.join(root, "public", "img", `${name}-${w}.avif`));
      await resized.clone().webp({ quality: 88, alphaQuality: 94, effort: 4 }).toFile(path.join(root, "public", "img", `${name}-${w}.webp`));
    }
    manifest[name] = {
      file: `/img/${name}`,
      widths: WIDTHS,
      width: SIZE,
      height: SIZE,
      alt,
      source: "ai-new",
      demo: true,
      note: "Transparent cut-out from a generated ingredient flat-lay (defringed, no halo) with a baked soft contact shadow",
    };
    process.stdout.write(`  ${name}\n`);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildCutouts(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
