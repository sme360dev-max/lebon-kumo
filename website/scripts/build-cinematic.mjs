/**
 * The home story's photo set, made cinematic:  node scripts/build-cinematic.mjs
 *
 * Four of the client's strongest real photos (the three dishes from their
 * enhanced set and the cabinet from Google), each cut twice, tight on the food:
 *   cine-<name>-p   4:5 portrait   (the scattered prints)
 *   cine-<name>-s   1:1 square     (the inline pills in the sentence)
 *   cine-<name>-w   ~2.2:1 wide    (two dishes only: the /about image bands)
 * and ONE shared grade, so they read as one shoot:
 *   - deeper contrast (a gentle S-curve)
 *   - warm highlights, neutral shadows
 *   - slightly lifted blacks
 *   - a soft vignette
 * Writes public/img and merges into data/images.json. Also run at the end
 * of build-images.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ref = (...p) => path.join(root, "_reference", "v2", ...p);
const ai = (...p) => path.join(root, "scripts", "ai-src", ...p);

const SET = [
  {
    name: "chilli-eggs",
    file: ai("enhanced", "chilli-eggs.png"),
    alt: "Chilli Eggs: chilli scrambled eggs with cherry tomatoes, parmesan and chilli jam",
    source: "ai-edit",
    note: "Le Bon's own Uber Eats photo, re-lit by an image tool; cropped tight and given the story's cinematic grade",
    portrait: { left: 560, top: 90, width: 1000, height: 1250 },
    square: { left: 500, top: 150, width: 1100, height: 1100 },
    wide: { left: 0, top: 300, width: 2000, height: 900 },
  },
  {
    name: "smashed-avo",
    file: ref("gpt-images", "enh-smashed-avo-beetroot.png"),
    alt: "Smashed avocado with beetroot hummus and feta on sourdough",
    source: "ai-edit",
    note: "Le Bon's own Google photo, re-lit (client-supplied enhanced set); cropped tight and given the story's cinematic grade",
    portrait: { left: 400, top: 60, width: 880, height: 1100 },
    square: { left: 340, top: 110, width: 1000, height: 1000 },
    wide: { left: 0, top: 250, width: 1600, height: 720 },
  },
  {
    name: "cappuccino-chai",
    file: ref("gpt-images", "enh-cappuccino-and-chai.png"),
    alt: "A cappuccino and a chai latte on an outdoor table",
    source: "ai-edit",
    note: "Le Bon's own Google photo, re-lit (client-supplied enhanced set); cropped tight and given the story's cinematic grade",
    portrait: { left: 330, top: 0, width: 960, height: 1200 },
    square: { left: 320, top: 60, width: 1120, height: 1120 },
  },
  {
    name: "cabinet",
    file: ref("photos-google", "cabinet-display.jpg"),
    alt: "The cake and pastry cabinet at Le Bon",
    source: "google",
    note: "The client's Google photo of the cabinet; cropped tight and given the story's cinematic grade",
    portrait: { left: 40, top: 190, width: 1040, height: 1300 },
    square: { left: 12, top: 340, width: 1100, height: 1100 },
  },
  {
    // two more of the client's dishes so /about never shows a photo twice
    name: "benedict",
    file: ref("gpt-images", "enh-eggs-benedict.png"),
    alt: "Eggs benedict with hollandaise, a coffee behind",
    source: "ai-edit",
    note: "Le Bon's own Google photo, re-lit (client-supplied enhanced set); cropped tight and given the story's cinematic grade",
    portrait: { left: 280, top: 0, width: 1024, height: 1280 },
    square: { left: 200, top: 100, width: 1180, height: 1180 },
  },
  {
    name: "waffle",
    file: ref("gpt-images", "enh-biscoff-waffle.png"),
    alt: "Cinnamon waffles with ice cream and Biscoff",
    source: "ai-edit",
    note: "Le Bon's own Google photo, re-lit (client-supplied enhanced set); cropped tight and given the story's cinematic grade",
    portrait: { left: 330, top: 80, width: 960, height: 1200 },
    square: { left: 260, top: 100, width: 1100, height: 1100 },
  },
];

/** the shared cinematic grade, on raw RGB */
export function cinematic({ data, width, height }) {
  const out = Buffer.alloc(data.length);
  const lift = 0.055; // blacks never below ~14/255
  const s = (v) => {
    // gentle S-curve around the middle for deeper contrast
    const c = v - 0.5;
    return 0.5 + c * 1.16 - c * c * c * 0.6;
  };
  const cx = width / 2, cy = height / 2;
  const maxR = Math.hypot(cx, cy);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      let r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      r = s(r); g = s(g); b = s(b);
      // warm the highlights, keep the shadows neutral
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const hi = Math.max(0, (lum - 0.45) / 0.55);
      r += 0.045 * hi; g += 0.012 * hi; b -= 0.04 * hi;
      // a soft vignette: up to ~22% darker in the far corners
      const d = Math.hypot(x - cx, y - cy) / maxR;
      const v = 1 - 0.22 * Math.pow(Math.max(0, (d - 0.45) / 0.55), 1.6);
      r *= v; g *= v; b *= v;
      // lifted blacks
      out[i] = Math.round(255 * Math.min(1, Math.max(0, lift + r * (1 - lift))));
      out[i + 1] = Math.round(255 * Math.min(1, Math.max(0, lift + g * (1 - lift))));
      out[i + 2] = Math.round(255 * Math.min(1, Math.max(0, lift + b * (1 - lift))));
    }
  }
  return out;
}

async function graded(file, box) {
  const { data, info } = await sharp(file).extract(box).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return sharp(cinematic({ data, width: info.width, height: info.height }), { raw: { width: info.width, height: info.height, channels: 3 } })
    .png()
    .toBuffer();
}

async function emit(manifest, id, buffer, widths, meta) {
  const info = await sharp(buffer).metadata();
  for (const w of widths) {
    const resized = sharp(buffer).resize({ width: w, kernel: "lanczos3" }).sharpen({ sigma: 0.5 });
    await resized.clone().avif({ quality: 46, effort: 6 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
    await resized.clone().webp({ quality: 84, effort: 4 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
  }
  const top = widths.at(-1);
  manifest[id] = { file: `/img/${id}`, widths, width: top, height: Math.round((top * info.height) / info.width), alt: meta.alt, source: meta.source, demo: true, note: meta.note };
  process.stdout.write(`  ${id}  ${widths.join("/")}\n`);
}

export async function buildCinematic(manifest) {
  for (const photo of SET) {
    await emit(manifest, `cine-${photo.name}-p`, await graded(photo.file, photo.portrait), [320, 480, 640, 960], photo);
    await emit(manifest, `cine-${photo.name}-s`, await graded(photo.file, photo.square), [160, 240, 320, 480, 720], photo);
    if (photo.wide) await emit(manifest, `cine-${photo.name}-w`, await graded(photo.file, photo.wide), [640, 960, 1280, photo.wide.width], photo);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "src", "data", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildCinematic(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
