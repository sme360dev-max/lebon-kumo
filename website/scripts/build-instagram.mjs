/**
 * The client's own Instagram material:  node scripts/build-instagram.mjs
 *
 * Source: _reference/instagram/clips (read-only; 720x1280 phone video). Every
 * still is re-extracted from its clip at the sharpest frame of its shot
 * (scripts/_sharp-scan.mjs ranked them), cropped, and given the story's ONE
 * cinematic grade (build-cinematic.mjs), so it sits with the rest of the set.
 * Nothing is upscaled: the clips are 720px wide, so the largest still is
 * 720px and full-size slots use the looping video instead.
 *
 * Writes
 *   public/img/ig-<name>-p   4:5 portrait   (prints, cards, booking scenes)
 *   public/img/ig-<name>-s   1:1 square     (the inline pills), where needed
 *   public/img/ig-<name>-t   3:4 tall       (the About zoom), where needed
 *     as a 5.5s seamless loop (the last half second crossfades into the first),
 *     no audio, graded to match, at display size.
 * and merges the stills into data/images.json. Also run by build-images.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { cinematic } from "./build-cinematic.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clip = (name) => path.join(root, "_reference", "instagram", "clips", `${name}.mp4`);
const frameFile = (name) => path.join(root, "_reference", "instagram", "frames", `${name}.jpg`);
const NOTE = "Le Bon's own Instagram video; the sharpest frame of the shot, cropped and given the site's cinematic grade";

/** each still: which clip and second (or a supplied frame), and its crops (720px wide source) */
export const IG = [
  { name: "latte", from: ["barista-brew", 9.6], alt: "A flat white with tulip latte art on the marble bar", p: 380, s: 495 },
  { name: "brunch", from: ["winter-moments", 13.33], alt: "A big breakfast plate with eggs, bacon and roast tomatoes, outside the café window", p: 340, s: 430 },
  { name: "pancakes", from: ["winter-moments", 8.9], alt: "Blueberry pancakes with cream and fairy floss", p: 380, s: 520 },
  { name: "takeaway", from: ["winter-moments", 5.83], alt: "A Le Bon takeaway cup held up to a rainy window", p: 260, s: 400 },
];

/** one full-resolution frame, as PNG */
function grab(name, t) {
  return execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", clip(name), "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], { maxBuffer: 64 << 20 });
}

async function graded(input, box) {
  const { data, info } = await sharp(input).extract(box).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return sharp(cinematic({ data, width: info.width, height: info.height }), { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
}

async function emit(manifest, id, buffer, widths, alt, note = NOTE) {
  const info = await sharp(buffer).metadata();
  const sizes = widths.filter((w) => w <= info.width);
  for (const w of sizes) {
    const r = sharp(buffer).resize({ width: w, kernel: "lanczos3" }).sharpen({ sigma: 0.45 });
    await r.clone().avif({ quality: 50, effort: 6 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
    await r.clone().webp({ quality: 82, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
  }
  const top = sizes.at(-1);
  manifest[id] = { file: `/img/${id}`, widths: sizes, width: top, height: Math.round((top * info.height) / info.width), alt, source: "instagram", demo: true, note };
  process.stdout.write(`  ${id}  ${sizes.join("/")}\n`);
}

export async function buildInstagram(manifest) {
  for (const still of IG) {
    const src = still.frame ? readFileSync(frameFile(still.frame)) : grab(...still.from);
    if (still.p !== undefined) await emit(manifest, `ig-${still.name}-p`, await graded(src, typeof still.p === "number" ? { left: 0, top: still.p, width: 720, height: 900 } : still.p), [320, 480, 640, 720], still.alt);
    if (still.s !== undefined) await emit(manifest, `ig-${still.name}-s`, await graded(src, { left: 0, top: still.s, width: 720, height: 720 }), [160, 240, 320, 480, 720], still.alt);
    if (still.t !== undefined) await emit(manifest, `ig-${still.name}-t`, await graded(src, { left: 0, top: still.t, width: 720, height: 960 }), [480, 720], still.alt);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  await buildInstagram(manifest);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
