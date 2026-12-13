/**
 * Brings the café's own words and photos into the build:  node scripts/pull-content.mjs [--dev]
 *
 * Runs before `next build` and `next dev`. Fetches what is saved in the admin (Website content, and
 * the dish names, descriptions and photos) from the backend at NEXT_PUBLIC_API_BASE_URL, prepares
 * each uploaded photo in AVIF at the sizes the site shows plus one full-size fallback, and writes
 *   .cms/content.json            read by next.config.ts, used by src/lib/cms.ts
 *   public/cms/*                 the prepared photos (their names carry a hash, so they cache for good)
 *   public/content-version.json  which version this build shows (the admin compares it with its own)
 * None of these are committed.
 *
 * If the backend can't be reached the build stops, so a website that already shows the café's
 * content is never replaced by one with the starting copy. A backend without this feature (404) has
 * no such content yet: the build goes on. With --dev every problem is only a warning, and a website
 * already running (`npm run dev`) restarts with the new content: saving in a local admin runs this.
 */
import { mkdir, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import nextEnv from "@next/env";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const photoDir = path.join(root, "public", "cms");
const EMPTY = { version: "", text: {}, menu: {}, images: {} };

/** a dish's photo, shaped like the menu's own (the menu shows a square of it, and all of it when opened) */
const DISH = { ratio: [5, 4], widths: [240, 320, 480, 640, 900, 1400] };

/** the pictures one upload becomes: [{ id, ratio | cutout, widths, format }] */
export function picturesOf(slot, slots) {
  if (slot.startsWith("dish--")) return [{ id: slot, ...DISH }];
  const info = slots[slot];
  return info ? (info.crops ?? [{ ...info, id: slot }]) : [];
}

/** the largest box of this shape inside the photo, placed on the chosen part of it (fx, fy: 0 to 1) */
export function cropBox(width, height, [rw, rh], [fx, fy]) {
  const ratio = rw / rh;
  const w = Math.min(width, Math.round(height * ratio));
  const h = Math.min(height, Math.round(width / ratio));
  return { left: Math.round((width - w) * fx), top: Math.round((height - h) * fy), width: w, height: h };
}

/** Writes one picture at every size (skipping those already there) and returns its manifest entry. */
export async function preparePhoto(id, source, meta, spec, dir = photoDir) {
  const upright = await sharp(source).rotate().png().toBuffer();
  const size = await sharp(upright).metadata();
  // a cut-out is trimmed, then centred on a clear square, like the ones it stands in for
  const square = async (cut) => {
    const { width: w, height: h } = await sharp(cut).metadata();
    const side = Math.round(Math.max(w, h) * 1.04);
    return sharp(cut).resize({ width: side, height: side, fit: "contain", withoutEnlargement: true, background: "#0000" }).png().toBuffer();
  };
  const shaped = spec.cutout
    ? await square(await sharp(upright).trim({ threshold: 1 }).png().toBuffer())
    : await sharp(upright).extract(cropBox(size.width, size.height, spec.ratio, meta.focus)).png().toBuffer();
  const { width, height } = await sharp(shaped).metadata();
  const widths = [...new Set(spec.widths.map((w) => Math.min(w, width)))].sort((a, b) => a - b);
  // the name changes with the photo and with how it is cropped
  const name = `${id}-${meta.hash.slice(0, 10)}-${meta.focus.map((f) => Math.round(f * 100)).join("x")}`;
  const largest = widths.at(-1);
  const files = [];
  const resized = (w) => sharp(shaped).resize({ width: w, kernel: "lanczos3" });
  if (spec.format === "jpg") {
    files.push([`${name}-${largest}.jpg`, () => resized(largest).flatten({ background: "#a9cce3" }).jpeg({ quality: 86, mozjpeg: true })]);
  } else {
    for (const w of widths) files.push([`${name}-${w}.avif`, () => resized(w).avif({ quality: spec.cutout ? 60 : 56, effort: 4 })]);
    files.push([`${name}-${largest}.webp`, () => resized(largest).webp({ quality: 82, alphaQuality: 90 })]);
  }
  const existing = new Set(await readdir(dir).catch(() => []));
  for (const [file, make] of files) if (!existing.has(file)) await make().toFile(path.join(dir, file));
  return {
    files: files.map(([file]) => file),
    entry: { file: `/cms/${name}`, widths, width: largest, height: Math.round((height / width) * largest), alt: meta.alt, source: "client", demo: true },
  };
}

async function get(url, tries) {
  for (let attempt = 1; ; attempt++) {
    try {
      // Render's free plan takes up to a minute to wake
      const response = await fetch(url, { signal: AbortSignal.timeout(70_000), cache: "no-store" });
      if (response.ok || response.status === 404) return response;
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (attempt >= tries) throw new Error(`${url}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

async function save(content, keep, dev = false) {
  await mkdir(path.join(root, ".cms"), { recursive: true });
  await mkdir(photoDir, { recursive: true });
  for (const file of await readdir(photoDir)) if (!keep.has(file)) await rm(path.join(photoDir, file));
  const file = path.join(root, ".cms", "content.json");
  const next = JSON.stringify(content);
  const changed = (await readFile(file, "utf8").catch(() => "")) !== next;
  await writeFile(file, next);
  await writeFile(path.join(root, "public", "content-version.json"), JSON.stringify({ version: content.version }));
  // next.config.ts reads the content when it starts; a running `next dev` restarts when that file is touched
  if (changed && dev) await utimes(path.join(root, "next.config.ts"), new Date(), new Date());
}

async function pull(base, tries, dev) {
  const response = await get(`${base}/api/content/`, tries);
  if (response.status === 404) {
    console.warn("content: this backend has no Website content yet, so the site keeps its starting copy");
    return save(EMPTY, new Set(), dev);
  }
  const data = await response.json();
  const slots = JSON.parse(await readFile(path.join(root, "cms", "fields.json"), "utf8")).images;
  await mkdir(photoDir, { recursive: true });
  const images = {};
  const keep = new Set();
  for (const [id, meta] of Object.entries(data.images)) {
    const specs = picturesOf(id, slots);
    if (specs.length === 0) continue;
    const photo = await get(`${base}${meta.url}`, tries);
    if (!photo.ok) throw new Error(`${base}${meta.url}: HTTP ${photo.status}`);
    const source = Buffer.from(await photo.arrayBuffer());
    for (const { id: picture, ...spec } of specs) {
      const done = await preparePhoto(picture, source, meta, spec);
      images[picture] = done.entry;
      for (const file of done.files) keep.add(file);
    }
  }
  await save({ version: data.version, text: data.text, menu: data.menu, images }, keep, dev);
  console.log(`content: version ${data.version || "(no changes)"}, ${Object.keys(data.text).length} texts, ${Object.keys(data.menu).length} dishes, ${Object.keys(data.images).length} photos`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dev = process.argv.includes("--dev");
  nextEnv.loadEnvConfig(root, dev, { info: () => {}, error: console.error });
  const base = process.env.NEXT_PUBLIC_DEMO === "1" ? "" : (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
  if (!base) await save(EMPTY, new Set());
  else {
    try {
      await pull(base, dev ? 1 : 4, dev);
    } catch (error) {
      if (dev) console.warn(`content: ${error.message}. Using what was pulled last (start the backend, then run this again).`);
      else {
        console.error(`content: ${error.message}\nThe build stops here, so the website online stays as it is.`);
        process.exit(1);
      }
    }
  }
}
