/**
 * Image pipeline:  node scripts/build-images.mjs
 *
 * Reads the client's real photos from _reference/ (read-only) and the AI
 * images exported to scripts/ai-src/, then writes optimised AVIF + WebP files
 * to public/img/, the typed manifest data/images.json and the hero
 * geometry data/hero-scene.json.
 *
 * Every manifest entry carries
 *   source: "uber" | "google" | "ai-edit" | "ai-new"
 *   demo:   true            (the client can swap in their own photography)
 *
 * Every food, drink and place photo passes through ONE grade (scripts/grade.mjs)
 * so the whole set reads as one shoot. Originals are never modified.
 */
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { defringe, fromRaw, grade, isolateCentre, onCream, toRaw } from "./grade.mjs";
import { buildHeroScene } from "./hero-scene.mjs";
import { labelContrast } from "./label-contrast.mjs";
import { buildTrail } from "./build-trail.mjs";
import { buildTable } from "./build-table.mjs";
import { buildScenes } from "./build-scenes.mjs";
import { buildWidths } from "./build-widths.mjs";
import { buildCutouts } from "./build-cutouts.mjs";
import { buildFooter } from "./build-footer.mjs";
import { buildCinematic } from "./build-cinematic.mjs";
import { buildInstagram } from "./build-instagram.mjs";
import { buildAbout } from "./build-about.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ref = (...p) => path.join(root, "_reference", ...p);
const ai = (...p) => path.join(root, "scripts", "ai-src", ...p);
const outDir = path.join(root, "public", "img");

sharp.cache(false);
const LIMIT = { limitInputPixels: false };

const manifest = {};
const skipped = [];
const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  );

/** Run a sharp pipeline through the house grade. */
async function graded(input, opts = {}) {
  return fromRaw(grade(await toRaw(input), opts));
}

/** Images whose pixels changed after they shipped get a new file name: /img is served immutable, so a
 *  returning visitor never keeps the old one (round 16: the glass and the liquids re-cut to the glass's
 *  measured walls). */
const FILE_VERSION = Object.fromEntries(
  ["hero-glass-front", "hero-liquid-iced-matcha", "hero-liquid-iced-latte", "hero-liquid-berry-bliss", "hero-liquid-peanut-butter-banana", "hero-liquid-minty-matcha", "hero-liquid-salted-caramel"].map((id) => [id, "r16"]),
);
const stem = (id) => (FILE_VERSION[id] ? `${id}-${FILE_VERSION[id]}` : id);

/** Write one image at several widths in AVIF + WebP and record it. */
async function emit(id, pipeline, meta, widths, { alpha = false } = {}) {
  const base = await pipeline.png().toBuffer();
  const { width, height } = await sharp(base).metadata();
  const sizes = [...new Set(widths.map((w) => Math.min(w, width)))].sort((a, b) => a - b);
  for (const w of sizes) {
    const resized = sharp(base).resize({ width: w, kernel: "lanczos3" });
    await resized.clone().avif({ quality: alpha ? 60 : 56, effort: 4 }).toFile(path.join(outDir, `${stem(id)}-${w}.avif`));
    await resized.clone().webp({ quality: alpha ? 86 : 82, alphaQuality: 92, effort: 4 }).toFile(path.join(outDir, `${stem(id)}-${w}.webp`));
  }
  const largest = sizes.at(-1);
  manifest[id] = {
    file: `/img/${stem(id)}`,
    widths: sizes,
    width: largest,
    height: Math.round((height / width) * largest),
    alt: meta.alt,
    source: meta.source,
    demo: true,
    ...(meta.note ? { note: meta.note } : {}),
  };
  process.stdout.write(`  ${id}  ${sizes.join("/")}\n`);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const site = JSON.parse(await readFile(path.join(root, "src", "data", "site.json"), "utf8"));

  /* ── 1. the hero: ONE studio photo, liquids that differ only inside the glass ── */
  console.log("hero scene");
  const scene = await buildHeroScene();
  const heroOut = (...p) => ai("hero-out", ...p);
  const W = scene.size.width;
  // grade the whole scene once; the glass occluder is cut from the SAME graded pixels
  const sceneRaw = grade(await toRaw(sharp(heroOut("scene.png"))), { seed: "hero", grain: 0.01, warmth: 0.2 });
  await emit("hero-scene", fromRaw(sceneRaw), { alt: "A tall ribbed glass of Le Bon iced matcha on crushed ice", source: "ai-new", note: "One studio photo generated from Le Bon's real iced matcha photo (same glass and straw); only the liquid changes per drink" }, [960, 1600, 2400]);
  const g = scene.glassBox;
  const glassAlpha = await sharp(heroOut("glass-front.png")).extractChannel("alpha").raw().toBuffer();
  const front = Buffer.alloc(g.width * g.height * 4);
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) {
    const si = ((y + g.top) * W + x + g.left) * 4, o = (y * g.width + x) * 4;
    front[o] = sceneRaw.data[si]; front[o + 1] = sceneRaw.data[si + 1]; front[o + 2] = sceneRaw.data[si + 2];
    front[o + 3] = glassAlpha[y * g.width + x];
  }
  await emit("hero-glass-front", sharp(front, { raw: { width: g.width, height: g.height, channels: 4 } }), { alt: "", source: "ai-new", note: "The glass from the hero photo itself, so tiles pass behind it" }, [260, g.width], { alpha: true });
  for (const drink of site.heroDrinks) {
    const file = heroOut(`liquid-${drink.key}.png`);
    const have = scene.drinks[drink.key] && scene.drinks[drink.key] !== "missing";
    const srcFile = have ? file : heroOut("liquid-iced-matcha.png");
    if (!have) skipped.push(`hero liquid for ${drink.key} (scripts/ai-src/hero-${drink.key}.png): showing the iced matcha liquid`);
    const patch = grade(await toRaw(sharp(srcFile)), { seed: `liquid-${drink.key}`, grain: 0.01, warmth: 0.2 });
    await emit(drink.liquid, fromRaw(patch), { alt: "", source: "ai-new", note: have ? "The liquid area of the hero photo for this drink (AI edit of the same photo, composited inside the liquid mask only)" : "PLACEHOLDER: iced matcha liquid" }, [scene.liquidBox.width], { alpha: true });
  }
  await writeFile(
    path.join(root, "src", "data", "hero-scene.json"),
    JSON.stringify({ size: scene.size, glassBox: scene.glassBox, liquidBox: scene.liquidBox, label: scene.label }, null, 2) + "\n",
  );

  /* ── 2. ingredient tiles: clean cut-outs centred on cream ── */
  console.log("tiles");
  for (const [id, sheet, left, top, size, alt] of site.tileCuts) {
    const file = ai(`flatlay-${sheet}-cut.png`);
    if (!(await exists(file))) {
      skipped.push(`${id} (scripts/ai-src/flatlay-${sheet}-cut.png)`);
      continue;
    }
    const meta = await sharp(file, LIMIT).metadata();
    const l = Math.max(0, Math.min(meta.width - size, left)), t = Math.max(0, Math.min(meta.height - size, top));
    let img = await toRaw(sharp(file, LIMIT).extract({ left: l, top: t, width: size, height: size }));
    img = defringe(isolateCentre(img), { erode: 1.5, feather: 0.5 });
    const tile = await onCream(img, 360);
    await emit(id, await graded(tile, { seed: id, grain: 0.008, warmth: 0.3 }), { alt, source: "ai-new", note: "Cut out from a generated ingredient flat-lay (edges defringed, eroded 1.5px, feathered 0.5px) and set on cream" }, [180, 360]);
  }

  /* ── 3. food, drink and place photos: enhanced where an enhanced version exists ── */
  // enhanced versions: the client-supplied set in _reference/v2/gpt-images/ (enh-<source name>.png,
  // 1600x1280) wins; scripts/ai-src/enhanced/ covers the dishes that set does not include
  const enhancedFile = async (name, source) => {
    const supplied = ref("v2", "gpt-images", `enh-${name}${name === "omelette" && source === "google" ? "-google" : ""}.png`);
    if (await exists(supplied)) return supplied;
    const own = ai("enhanced", `${name}.png`);
    return (await exists(own)) ? own : null;
  };
  const photo = async (id, original, name, alt, source, widths) => {
    const enhanced = await enhancedFile(name, source);
    if (enhanced) {
      await emit(id, await graded(sharp(enhanced, LIMIT), { seed: id }), { alt, source: "ai-edit", note: `Le Bon's own ${source === "uber" ? "Uber Eats" : "Google"} photo, re-lit and sharpened by an image tool (same dish, plate and plating); original kept in _reference/` }, [480, 900, 1400, 1600]);
    } else {
      await emit(id, await graded(sharp(original), { seed: id }), { alt, source }, widths);
    }
  };
  const uberPhotos = {
    "berry-bliss": "Berry Bliss smoothie on the terrazzo table",
    bruschetta: "Bruschetta on rye sourdough",
    "caesar-salad": "Caesar Salad",
    "chilli-eggs": "Chilli Eggs: chilli scrambled eggs with cherry tomatoes, parmesan and chilli jam",
    "iced-latte": "Iced latte on the terrazzo table",
    "iced-matcha": "Iced matcha on the terrazzo table",
    "mediterranean-melt": "Mediterranean Melt bagel",
    "mediterranean-omelette": "Mediterranean Omelette on sourdough",
    "peanut-butter-banana": "Peanut Butter and Banana smoothie",
    "smashed-avocado": "Smashed Avocado with beetroot hummus and feta",
    "steak-sandwich": "Steak Sandwich with chips",
    "the-double": "The Double: bacon, sausage and egg bagel",
  };
  console.log("photos (uber)");
  for (const [file, alt] of Object.entries(uberPhotos)) {
    await photo(`photo-${file}`, ref("photos-hd", `${file}.jpg`), file, alt, "uber", [480, 900, 1400]);
  }
  const googlePhotos = {
    "photo-cabinet": ["cabinet-display", "The cake and pastry cabinet at Le Bon"],
    "photo-storefront": ["storefront", "Le Bon's shopfront at Dernancourt Shopping Centre"],
    "photo-exterior": ["exterior-side", "Outdoor tables along the side of Le Bon"],
    "photo-signage": ["signage", "The Le Bon Coffee House & Bar sign"],
    "photo-cappuccino-chai": ["cappuccino-and-chai", "A cappuccino and a chai latte on an outdoor table"],
    "photo-eggs-benedict": ["eggs-benedict", "Eggs Benedict with hollandaise"],
    "photo-cinnamon-waffles": ["biscoff-waffle", "Waffles with ice cream and Biscoff"],
    "photo-omelette-table": ["omelette", "An omelette with sourdough at Le Bon"],
    "photo-avo-table": ["smashed-avo-beetroot", "Smashed avocado with beetroot hummus and feta"],
  };
  console.log("photos (google)");
  for (const [id, [file, alt]] of Object.entries(googlePhotos)) {
    await photo(id, ref("v2", "photos-google", `${file}.jpg`), file, alt, "google", [480, 900, 1500]);
  }

  /* ── 4. menu photos with no real photo at all (generated in Le Bon's plating style) ── */
  const atlas = { b: ai("atlas-b.png"), e: ai("atlas-e.png") };
  const cut = (which, left, top, width, height) => sharp(atlas[which], LIMIT).extract({ left, top, width, height });
  if (await exists(atlas.b)) {
    console.log("generated menu photos");
    await emit("photo-minty-matcha", await graded(cut("b", 2, 1800, 1404, 1136), { seed: "photo-minty-matcha" }), { alt: "Minty Matcha smoothie on the terrazzo table", source: "ai-new", note: "Generated from Le Bon's real iced matcha photo" }, [480, 900, 1400]);
    await emit("photo-salted-caramel", await graded(cut("b", 1410, 1800, 1404, 1136), { seed: "photo-salted-caramel" }), { alt: "Salted Caramel shake on the terrazzo table", source: "ai-new", note: "Generated from Le Bon's real iced matcha photo" }, [480, 900, 1400]);
    await emit("photo-labneh-eggs", await graded(cut("b", 2818, 1800, 1404, 1136), { seed: "photo-labneh-eggs" }), { alt: "Labneh Eggs with pine nuts, mint and sumac", source: "ai-new", note: "Generated in Le Bon's real plating style" }, [480, 900, 1400]);
    await emit("photo-bon-breakfast", await graded(cut("b", 4226, 1800, 1404, 1136), { seed: "photo-bon-breakfast" }), { alt: "Bon Breakfast: eggs, bacon, sausage, mushroom, tomato, hash brown and beans", source: "ai-new", note: "Generated in Le Bon's real plating style" }, [480, 900, 1400]);
  } else skipped.push("generated menu photos (scripts/ai-src/atlas-b.png)");
  if (await exists(atlas.e)) {
    await emit("photo-falafel-feast", await graded(cut("e", 2, 0, 1404, 1136), { seed: "photo-falafel-feast" }), { alt: "Falafel Feast on beetroot hummus with fattoush", source: "ai-new", note: "Generated in Le Bon's real plating style" }, [480, 900, 1400]);
  } else skipped.push("photo-falafel-feast (scripts/ai-src/atlas-e.png)");

  /* ── 5. brand: icon + social image ── */
  console.log("brand");
  const navy = "#14273a";
  const emblem = await sharp(ref("brand", "emblem-arch.svg"), { density: 400 }).resize({ height: 360 }).png().toBuffer();
  const emblemNavy = await sharp(emblem).composite([{ input: { create: { width: 1, height: 1, channels: 4, background: navy } }, tile: true, blend: "in" }]).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 4, background: "#a9cce3" } })
    .composite([
      { input: Buffer.from('<svg width="512" height="512"><rect width="512" height="512" rx="116" fill="#fff"/></svg>'), blend: "dest-in" },
      { input: emblemNavy, gravity: "centre" },
    ])
    .png()
    .toFile(path.join(root, "src", "app", "icon.png"));
  const logoWhite = await sharp(ref("brand", "logo-white.png")).resize({ width: 420 }).png().toBuffer();
  // social image: the hero photo, glass to the right, logo on the dark left
  const og = await fromRaw(sceneRaw).extract({ left: 480, top: 150, width: 2240, height: 1176 }).resize(1200, 630).png().toBuffer();
  await sharp(og)
    .composite([{ input: logoWhite, left: 64, top: 250 }])
    .jpeg({ quality: 86 })
    .toFile(path.join(root, "public", "og.jpg"));

  console.log("explore trail");
  await buildTrail(manifest);
  await buildTable(manifest);
  await buildScenes(manifest);
  await buildCutouts(manifest);
  await buildFooter(manifest);
  await buildCinematic(manifest);
  await buildInstagram(manifest);
  await buildAbout(manifest);
  await buildWidths(manifest);
  // images the site no longer shows (replaced features): built along the way, then dropped from the
  // manifest and from public/ so they never ship
  const RETIRED = [
    "photo-cabinet",
    "photo-exterior",
    "photo-signage",
    "photo-omelette-table",
    "photo-avo-table",
    "table-cup",
    "scene-cappuccino",
    "scene-omelette",
    "scene-benedict",
    "scene-slate",
    "cine-chilli-eggs-p",
    "cine-chilli-eggs-s",
    "cine-smashed-avo-p",
    "cine-smashed-avo-s",
    "cine-cappuccino-chai-p",
    "cine-cappuccino-chai-s",
    "cine-cabinet-p",
    "cine-cabinet-s",
    "cine-chilli-eggs-w",
    "cine-smashed-avo-w",
    "cine-benedict-p",
    "cine-benedict-s",
    "cine-waffle-p",
    "cine-waffle-s",
    "ig-latte-p",
    "ig-takeaway-p",
  ];
  for (const id of RETIRED) {
    const entry = manifest[id];
    if (!entry) continue;
    for (const w of entry.widths) for (const ext of ["avif", "webp"]) await rm(path.join(root, "public", `${entry.file}-${w}.${ext}`), { force: true });
    delete manifest[id];
  }
  await writeFile(path.join(root, "src", "data", "images.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`\n${Object.keys(manifest).length} images → data/images.json`);
  // the label colour on the glass, per drink, by contrast against its own liquid
  console.table(await labelContrast());
  if (skipped.length) console.warn(`\nSKIPPED (source missing):\n  ${skipped.join("\n  ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
